import { getCurrentUser } from "@/lib/data";
import { isDeckUuid } from "@/lib/member-decks";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; sandbox" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const missing = () => new Response(null, { status: 404, headers });
  const { id } = await params;
  if (!isDeckUuid(id)) return missing();
  const user = await getCurrentUser();
  if (user?.is_anonymous !== false) return missing();
  const client = await createSupabaseServerClient();
  const { data, error } = await client.from("deck_builds").select("recipe_image")
    .eq("user_id", user.id).eq("id", id).maybeSingle();
  if (error || !data?.recipe_image) return missing();
  const bytes = Buffer.from(data.recipe_image, "base64");
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return missing();
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
}
