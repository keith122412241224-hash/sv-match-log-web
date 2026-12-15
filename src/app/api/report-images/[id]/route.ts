import type { NextRequest } from "next/server";
import { imageId } from "@/lib/editorial-article";
import { creatorClient } from "@/lib/creator/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const missing = () => new Response(null, { status: 404, headers: noStore });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!imageId.test(id)) return missing();
  const preview = request.nextUrl.searchParams.get("preview") === "1";
  try {
    const client = preview ? (await creatorClient()).client : await createSupabaseServerClient();
    const result = await client.rpc("read_editorial_image", { p_id: id, p_preview: preview })
      .abortSignal(AbortSignal.timeout(8000));
    if (result.error || !result.data) return missing();
    return new Response(new Uint8Array(Buffer.from(result.data, "base64")), {
      headers: { ...noStore, "Content-Type": "image/webp", "Content-Security-Policy": "default-src 'none'" },
    });
  } catch {
    return missing();
  }
}
