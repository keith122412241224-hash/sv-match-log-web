import { getPublicMeta } from "@/lib/public-meta";

export const dynamic = "force-dynamic";

export async function GET() {
  // Reuse /meta's public cutoff, suppression rules and order. No account or deck IDs.
  const meta = await getPublicMeta();
  const data = meta?.snapshot ? {
    environmentName: meta.environmentName,
    encounters: meta.snapshot.encounters
  } : null;
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
