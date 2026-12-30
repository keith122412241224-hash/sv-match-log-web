import { notFound } from "next/navigation";
import { LiveWindow } from "@/components/creator/LiveWindow";
import { ArtworkFrame } from "@/components/creator/ArtworkFrame";
import { loadEdition } from "@/lib/creator/live-edition";
import { buildDisplay, settingsFor, type Search } from "@/lib/creator/live-output";

export const dynamic = "force-dynamic";
export const metadata = { title: "OBS 配信画面", robots: { index: false, follow: false } };

export default async function LiveObsPage({ params, searchParams }: {
  params: Promise<{ view: string }>; searchParams: Promise<Search>;
}) {
  const { view } = await params;
  if (view !== "tier" && view !== "correlation") notFound();
  const settings = settingsFor(view, await searchParams);
  const edition = await loadEdition();
  const { output, message } = buildDisplay(edition, view, settings);
  const background = settings.transparent ? "transparent" : "#0f172a";
  const artwork = output ? <div style={{ width: "min(100vw, 177.77777778vh)" }}>
    <ArtworkFrame output={output} transparent={settings.transparent} />
  </div> : <p role="status" className="rounded-md bg-slate-950/90 p-4 text-white">{message}</p>;
  return <main data-live-obs={view} className="fixed inset-0 grid place-items-center overflow-hidden" style={{ background }}>
    <style>{'html, body { background: ' + background + ' !important; overflow: hidden; }'}</style>
    {edition.expiresAt == null ? artwork : <LiveWindow expiresAt={edition.expiresAt}>{artwork}</LiveWindow>}
  </main>;
}
