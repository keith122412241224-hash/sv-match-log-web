/* eslint-disable @next/next/no-img-element */
import { imageUrl, type CreatorImage } from "@/lib/creator/model";
import { correlationEdgeLabel, correlationNameStyle } from "@/lib/creator/correlation-display";
import { reviewArrow, reviewMild, reviewStrong } from "@/lib/creator/review-graph";
import { edgeGeometry, visibleCorrelation, type CorrelationDocument, type CorrelationNode } from "@/lib/creator/correlation";

const reviewLines = [
  { label: reviewStrong, color: "#fbbf24", width: 10 },
  { label: reviewMild, color: "#38bdf8", width: 5 }
];

type Box = { x: number; y: number; width: number; height: number };

// Try the middle of each arrow, then slide toward either end. Keep text inside
// the artwork, reserving space for the deck names and earlier measurements.
function statsPosition(source: CorrelationNode, target: CorrelationNode, via: { x: number; y: number },
  text: string, obstacles: Box[], top: number) {
  const width = Array.from(text).reduce((size,c) => size + (c.charCodeAt(0) < 128 ? 14 : 24), 12);
  const height = 38;
  let best = { x: 0, y: 0, width, height }, cost = Infinity;
  for (const step of [0, -.27, .27, -.5, .5, -.7, .7]) {
    const end = step < 0 ? source : target;
    const cx = via.x + (end.x + end.width / 2 - via.x) * Math.abs(step);
    const cy = via.y + (end.y + end.height / 2 - via.y) * Math.abs(step);
    for (const [dx,dy] of [[0,-26],[0,26],[0,0],[width/2+12,0],[-width/2-12,0]]) {
      const x = Math.max(10, Math.min(1910-width, cx + dx - width/2));
      const y = Math.max(top, Math.min(1070-height, cy + dy - height/2));
      let overlap = 0;
      for (const b of obstacles) {
        overlap += Math.max(0, Math.min(b.x+b.width, x+width) - Math.max(b.x, x)) *
          Math.max(0, Math.min(b.y+b.height, y+height) - Math.max(b.y, y));
      }
      if (!overlap) return { x, y, width, height };
      if (overlap < cost) { cost = overlap; best = { x, y, width, height }; }
    }
  }
  return best;
}

export function CorrelationArtwork({ document, title: legacyTitle, images, displayNames = {}, transparent = false }: { document: CorrelationDocument; title: string; images: CreatorImage[]; displayNames?: Record<string, string>; transparent?: boolean }) {
  const doc = visibleCorrelation(document);
  const title = doc.title ?? legacyTitle;
  const byId = new Map(images.map(image => [image.id,image]));
  const nodes = new Map(doc.nodes.map(node => [node.id,node]));
  const lines = reviewLines.filter(line => doc.edges.some(e => e.type !== "bidirectional" && e.label === line.label));
  const titleUnits = Array.from(title).reduce((sum,c) => sum + (c.charCodeAt(0) < 128 ? 0.65 : 1),0);
  const paths = doc.edges.flatMap(edge => {
    const source = nodes.get(edge.sourceNodeId), target = nodes.get(edge.targetNodeId);
    if (!source || !target) return [];
    const geometry = edgeGeometry(source,target);
    if (!geometry) return [];
    const line = edge.type !== "bidirectional" && lines.find(style => style.label === edge.label);
    const route = line ? reviewArrow(source,target,doc.nodes,line.label === reviewStrong) : null;
    const position = route?.label ?? geometry.label;
    const label = doc.showLabels !== false ? correlationEdgeLabel(edge.label) : "";
    return [{edge, target, source, geometry, line, route, position, label}];
  });
  const obstacles: Box[] = [...doc.nodes];
  for (const {label,position} of paths) {
    if (label) obstacles.push({x:position.x-92, y:position.y-26, width:184, height:36});
  }
  const measurements = paths.flatMap(({edge, route, source, target}) => {
    if (!route || doc.showStats === false || (edge.winRate == null && edge.matchCount == null)) return [];
    const text = edge.matchCount === 0 ? "実績なし" :
      [edge.winRate != null ? `${edge.winRate}%` : null, edge.matchCount != null ? `${edge.matchCount}戦` : null].filter(v => v != null).join(" / ");
    const box = statsPosition(source, target, {x:route.label.x, y:route.label.y+14}, text, obstacles, doc.showTitle ? 146 : 78);
    obstacles.push(box);
    return [{id: edge.id, text, x:box.x+box.width/2, y:box.y+box.height/2+8}];
  });
  return <div data-correlation-artwork style={{ position: "relative", width: 1920, height: 1080, overflow: "hidden", background: transparent ? "transparent" : "#0f172a", color: "#f8fafc", fontFamily: 'Arial, "Noto Sans JP", "Yu Gothic", sans-serif' }}>
    {doc.showTitle && <div style={{ position: "absolute", left: 48, top: 32, width: 1824, height: 72, fontSize: Math.min(40,1780 / Math.max(1,titleUnits)), fontWeight: 700, whiteSpace: "nowrap" }}>{title}</div>}
    {doc.edges.some(edge => edge.type !== "bidirectional") && <div data-correlation-legend style={{ position: "absolute", left: 48, top: doc.showTitle ? 100 : 32, fontSize: 28, lineHeight: "36px", color: "#cbd5e1" }}><span>矢印方向：有利側 → 不利側</span>
      {lines.length ? lines.map(line => <span key={line.label} style={{ marginLeft: 44, color: line.color }}>
        <span style={{ display: "inline-block", verticalAlign: "middle", background: line.color, width: 48, height: line.width, marginRight: 12 }} />
        {line.label}
      </span>) : <span style={{ fontSize: 22 }}>（片方向のみ）</span>}
      {measurements.length > 0 && <span style={{ marginLeft: 44, fontSize: 24 }}>勝率・対戦数は矢印の起点から見た実績</span>}
    </div>}
    <svg aria-label={lines.length ? "総合対面相性の矢印" : "手動の相性矢印"} width="1920" height="1080" viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {paths.map(({edge, target, source, geometry, line, route, position, label}) => {
        return <g key={edge.id} data-edge-id={edge.id}>
          {line && route ? <>
            <path d={route.d} stroke="#0f172a" strokeWidth={line.width + 6} fill="none" />
            <path d={route.d} stroke={line.color} strokeWidth={line.width} fill="none" />
            <polygon points={route.points} fill={line.color} stroke={line.color} strokeWidth="1" />
          </> : <>
            <line x1={geometry.start.x} y1={geometry.start.y} x2={geometry.end.x} y2={geometry.end.y} stroke="#38bdf8" strokeWidth="4" />
            <polygon points={geometry.points} fill="#38bdf8" />
          </>}
          {edge.type === "bidirectional" && <polygon points={edgeGeometry(target,source)!.points} fill="#38bdf8" />}
          {label && <text x={position.x} y={position.y} textAnchor="middle" fill="#f8fafc" stroke="#0f172a" strokeWidth="5" paintOrder="stroke" fontSize="24" fontWeight="700">{label}</text>}
          {!route && doc.showStats !== false && (edge.winRate != null || edge.matchCount != null) && <text x={position.x} y={position.y + (label ? 46 : 0)} textAnchor="middle" fill="#f8fafc" stroke="#0f172a" strokeWidth="5" paintOrder="stroke" fontSize="24" fontWeight="700">{[edge.winRate != null ? `${edge.winRate}%` : null,edge.matchCount != null ? `${edge.matchCount}戦` : null].filter(v=>v!==null).join(" / ")}</text>}
        </g>;
      })}
      {measurements.map(({id, text, x, y}) => <text key={id} data-review-stats={id} x={x} y={y} textAnchor="middle"
        fill="#f8fafc" stroke="#0f172a" strokeWidth="7" strokeLinejoin="round" paintOrder="stroke" fontSize="24" fontWeight="700">{text}</text>)}
    </svg>
    {doc.nodes.map(node => {
      const image = byId.get(node.imageId);
      const name = displayNames[node.imageId] ?? image?.name ?? "画像なし";
      const nameStyle = correlationNameStyle(name, node.width, node.height);
      const labelHeight = doc.showNames ? nameStyle.labelHeight : 0;
      return <div key={node.id} data-artwork-node={node.id} style={{ position: "absolute", left: node.x, top: node.y, width: node.width, height: node.height }}>
        {image ? <img alt={name} src={imageUrl(image)} width={node.width} height={node.height - labelHeight} draggable={false} style={{ display: "block", width: node.width, height: node.height - labelHeight, objectFit: "contain" }} /> : <span data-image-missing>画像なし</span>}
        {doc.showNames && <div data-correlation-name style={{ height: labelHeight, padding: "2px 4px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1.2, fontSize: nameStyle.fontSize, textAlign: "center", whiteSpace: "normal", textWrap: "balance", lineBreak: "strict", overflowWrap: "anywhere", color: "#f8fafc", textShadow: "0 1px 3px #0f172a, 1px 0 3px #0f172a" }}>{name}</div>}
      </div>;
    })}
  </div>;
}
