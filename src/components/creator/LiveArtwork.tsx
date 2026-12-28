/* eslint-disable @next/next/no-img-element */
import { deckPortrait, deckRing } from "@/lib/deck-portraits";
import { imageUrl, type CreatorImage } from "@/lib/creator/model";
import type { LiveOutput } from "@/lib/creator/live-output";
import { CorrelationArtwork } from "./CorrelationArtwork";

const colors = ["#cbd5e1", "#fda4af", "#fdba74", "#fde68a", "#86efac", "#93c5fd"];
const shadow = "0 2px 5px #0f172a, 0 0 3px #0f172a";

function Heading({ output }: { output: LiveOutput }) {
  const units = Array.from(output.title).reduce((n,c) => n + (c.charCodeAt(0) < 128 ? .7 : 1), 0);
  return <div style={{ position: "absolute", inset: "24px 40px auto", height: 54, display: "flex",
    alignItems: "center", lineHeight: 1.1, fontWeight: 700, whiteSpace: "nowrap", textShadow: shadow }}>
    {output.showTitle && <div style={{ fontSize: Math.min(42, 1500 / Math.max(1,units)) }}>{output.title}</div>}
    <div data-live-brand style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center", fontSize: 28 }}>
      <img src="/icon/sv-match-log-icon.png" alt="" width={46} height={46}
        style={{ display: "block", background: "white", borderRadius: 10 }} />
      SV Match Log
    </div>
  </div>;
}

// All slots in a diagram reserve the same caption space. Long names wrap at the
// class boundary where possible, without splitting small kana from their word.
function Portrait({ image, width, height, names }: {
  image: CreatorImage; width: number; height: number; names: boolean;
}) {
  const portrait = deckPortrait(image.name, image.reviewIcon?.className);
  const leader = portrait?.leader ?? image.reviewIcon?.className;
  const color = portrait ? deckRing[portrait.leader] : "#94a3b8";
  const font = Math.min(30, height * .144);
  const available = width - 8;
  const lines = [image.name];
  if (image.name.length * font > available) {
    const cut = leader && image.name.endsWith(leader) && image.name.length > leader.length
      ? image.name.length - leader.length : Math.ceil(image.name.length / 2);
    lines.splice(0, 1, image.name.slice(0,cut), image.name.slice(cut));
  }
  const caption = names ? font * 2.22 + 5 : 0;
  const size = Math.floor(Math.min(300, available, height - caption - 4));
  return <div data-review-icon style={{ display: "flex", flexDirection: "column", gap: names ? 5 : 0,
    alignItems: "center", justifyContent: "center", width, height }}>
    <img alt={image.name} src={imageUrl(image)} width={size} height={size} draggable={false}
      style={{ display: "block", width: size, height: size, borderRadius: "18%", border: "3px solid " + color,
        boxSizing: "border-box", objectFit: image.reviewIcon?.card ? "cover" : "contain", background: "#142031" }} />
    {names && <div data-live-name style={{ display: "grid", placeItems: "center", height: caption - 5,
      lineHeight: 1.1, textAlign: "center", fontSize: Math.min(font, ...lines.map(s => available / Math.max(1,s.length))),
      whiteSpace: "pre", fontWeight: 700, textShadow: shadow }}>{lines.join("\n")}</div>}
  </div>;
}

// Choose one consistent icon size across all tiers. Wrapping a particularly
// long tier onto a second line can improve readability for every row.
function tierGrid(counts: number[], names: boolean) {
  const available = 944 - Math.max(0, counts.length - 1) * 10;
  const candidates = Array.from({ length: Math.max(1, ...counts) }, (_, index) => {
    const columns = index + 1;
    const lines = counts.reduce((sum,n) => sum + Math.ceil(n / columns), 0);
    const width = Math.min(446, Math.floor(1632 / columns));
    const height = Math.floor(available / Math.max(1, lines));
    const font = Math.min(30, (height - 14) * .144);
    const icon = Math.min(300, width - 8, height - 18 - (names ? font * 2.22 + 5 : 0));
    const score = icon + (names ? Math.min(font, width / 8) * 3 : 0);
    return { columns, width, height, score };
  });
  return candidates.reduce((best, next) => next.score > best.score ? next : best);
}

export function LiveArtwork({ output, transparent = false }: { output: LiveOutput; transparent?: boolean }) {
  const header = <Heading output={output} />;
  if (output.kind === "correlation") {
    return <CorrelationArtwork document={output.graph} title={output.title} images={output.images}
      transparent={transparent} live={{ header, portrait: (image, node) =>
        <Portrait image={image} names={output.showNames} width={node.width} height={node.height} /> }} />;
  }
  const byId = new Map(output.images.map(image => [image.id, image]));
  const rows = output.rows.filter(row => row.imageIds.length);
  const grid = tierGrid(rows.map(row => row.imageIds.length), output.showNames);
  return <div data-tier-artwork style={{ position: "relative", width: 1920, height: 1080, overflow: "hidden",
    background: transparent ? "transparent" : "#0f172a", color: "#f8fafc", fontFamily: 'Arial, "Noto Sans JP", "Yu Gothic", sans-serif' }}>
    {header}
    <div style={{ position: "absolute", inset: "98px 40px auto", display: "grid", gap: 10 }}>
      {rows.map(({tier,imageIds}) => {
        const height = Math.ceil(imageIds.length / grid.columns) * grid.height;
        return <div key={tier ?? "pending"} data-live-tier={tier ?? "pending"} style={{ display: "flex", height, borderRadius: 14,
          overflow: "hidden", background: transparent ? "rgba(15,23,42,.68)" : "#1e2c42" }}>
          <div style={{ width: 176, background: colors[tier ?? 0] ?? colors[0], color: "#0f172a", display: "grid",
            placeItems: "center", fontWeight: 800, fontSize: tier === null ? 32 : 42 }}>
            {tier === null ? "評価保留" : "Tier " + tier}
          </div>
          <div style={{ margin: "0 auto", width: grid.columns * grid.width, display: "flex", flexWrap: "wrap",
            alignItems: "center", justifyContent: "center" }}>
            {imageIds.map(id => {
              const image = byId.get(id);
              return image ? <Portrait key={id} image={image} width={grid.width} height={grid.height-14} names={output.showNames} />
                : <span key={id} data-image-missing>画像なし</span>;
            })}
          </div>
        </div>;
      })}
    </div>
  </div>;
}
