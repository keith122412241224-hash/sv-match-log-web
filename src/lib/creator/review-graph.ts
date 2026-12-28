import type { CorrelationDocument, CorrelationEdge, CorrelationNode } from "./correlation";

type Point = { x: number; y: number };
type ReviewPair = { a: string; b: string; rating: number | null; count: number; winRate: number | null };
type Link = { from: number; to: number; strong: boolean; stats: Pick<CorrelationEdge, "winRate" | "matchCount"> };

// Use the existing editable labels so strength survives both saving and OBS reloads.
export const reviewStrong = "◎ かなり有利";
export const reviewMild = "○ やや有利";

export function isReviewValue(edge: CorrelationEdge) {
  return !edge.dataSource && (edge.label === reviewStrong || edge.label === reviewMild);
}

export function missingReviewValue(edge: CorrelationEdge) {
  return isReviewValue(edge) && edge.winRate == null && edge.matchCount == null;
}

function observed(pair: ReviewPair, source: string) {
  const rate = pair.winRate;
  return {
    winRate: !pair.count || rate == null ? null : Number((pair.a === source ? rate : 100 - rate).toFixed(1)),
    matchCount: pair.count ?? null
  };
}

// Older generated graphs saved the verdict but neither figure. Preserve
// placement, arrow directions and all existing values on an explicit repair.
export function restoreReviewValues(doc: CorrelationDocument, deckByImage: Map<string, string>, pairs: ReviewPair[]) {
  const decks = new Map(doc.nodes.map(n => [n.id, deckByImage.get(n.imageId)]));
  const lookup = new Map(pairs.map(p => [p.a + "/" + p.b, p]));
  let restored = 0;
  const edges = doc.edges.map(edge => {
    if (!missingReviewValue(edge)) return edge;
    const a = decks.get(edge.sourceNodeId), b = decks.get(edge.targetNodeId);
    if (!a || !b) return edge;
    const pair = lookup.get(a + "/" + b) ?? lookup.get(b + "/" + a);
    if (!pair || pair.count == null) return edge;
    restored++;
    return { ...edge, ...observed(pair, a) };
  });
  return { restored, document: restored ? { ...doc, edges, showStats: true } : doc };
}

export function reversedEdge(edge: CorrelationEdge): CorrelationEdge {
  const winRate = isReviewValue(edge) && edge.winRate != null ? Number((100 - edge.winRate).toFixed(1)) : edge.winRate;
  return { ...edge, sourceNodeId: edge.targetNodeId, targetNodeId: edge.sourceNodeId, winRate };
}

const side = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

// Separating axes of a segment and an axis-aligned rectangle.
export function intersects(a: Point, b: Point, center: Point, w: number, h: number) {
  return center.x + w >= Math.min(a.x, b.x) && center.x - w <= Math.max(a.x, b.x) &&
    center.y + h >= Math.min(a.y, b.y) && center.y - h <= Math.max(a.y, b.y) &&
    Math.abs(side(a,b,center)) <= Math.abs(b.y - a.y) * w + Math.abs(b.x - a.x) * h;
}

function positions(count: number, hub: boolean) {
  if (count <= 1) return [{ x: 960, y: 600 }];
  if (count <= 10) {
    const size = hub ? count - 1 : count;
    // Use two slots on either side of wider diagrams. A regular ten-point
    // ellipse leaves too little space for arrowheads at its narrow ends.
    if (size >= 7) {
      function arc(items: number, side: number) {
        return Array.from({length: items}, (_, i) => {
          const dx = Math.round(1440 * ((i + .5) / items - .5));
          return { x: 960 + dx, y: 600 + side * (340 - Math.round(52 * (dx / 480) ** 2)) };
        });
      }
      const top = Math.ceil((size - 4) / 2);
      const slots = [...arc(top, -1), { x: 1750, y: 450 }, { x: 1750, y: 750 },
        ...arc(size - 4 - top, 1).reverse(), { x: 170, y: 750 }, { x: 170, y: 450 }];
      if (hub) slots.push({ x: 960, y: 600 });
      return slots;
    }
    // Rotate even rings so the two sides have room for the deck names.
    return Array.from({ length: count }, (_, i) => {
      if (i === size) return { x: 960, y: 600 };
      const angle = (2 * i + (size % 2 === 0 ? 1 : 0)) * Math.PI / size;
      return { x: 960 + Math.round((size === 2 ? 520 : 770) * Math.sin(angle)),
        y: 600 - Math.round((size === 4 ? 410 : 328) * Math.cos(angle)) };
    });
  }
  const rows = Math.ceil(Math.sqrt(count / 2));
  const columns = Math.ceil(count / rows);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const items = Math.min(columns, count - row * columns);
    return { x: Math.round(960 + (index % columns - (items - 1) / 2 + (row % 2 ? .12 : -.12)) * 1760 / columns),
      y: Math.round(600 + (row - (rows - 1) / 2) * 870 / rows) };
  });
}

/** Prefer short arrows, clear sightlines and fewer crossings, especially for strong matchups. */
function layout(count: number, links: Link[]) {
  const size = count <= 5 ? 218 : count <= 8 ? 188 : count <= 10 ? 164 :
    Math.min(156, Math.floor(642 / Math.ceil(Math.sqrt(count / 2))));
  if (count > 30) return { size, points: positions(count, false) };
  function arrange(slots: Point[]) {
    // Cache geometry once per slot pair. Only the deck permutation changes during swaps.
    const costs = slots.map(a => slots.map(b => Math.hypot(b.x - a.x, b.y - a.y) / 1500 +
      (slots.some(c => c !== a && c !== b && intersects(a, b, c, size / 2 + 14, size / 2 + 14)) ? 7 : 0)));
    const order = slots.map((_, i) => i);
    function score() {
      let total = 0;
      for (const [i, edge] of links.entries()) {
        const a = slots[order[edge.from]], b = slots[order[edge.to]];
        total += costs[order[edge.from]][order[edge.to]] * (edge.strong ? 2 : 1);
        // Dense custom selections: bound the cost of the interactive preview.
        if (links.length > 80) continue;
        for (let j = 0; j < i; j++) {
          const other = links[j], c = slots[order[other.from]], d = slots[order[other.to]];
          if (side(a,b,c) * side(a,b,d) < 0 && side(c,d,a) * side(c,d,b) < 0)
            total += edge.strong || other.strong ? 4 : 2;
        }
      }
      return total;
    }
    let best = score();
    for (let round = 0; round < 4; round++) {
      const before = best;
      for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) {
        [order[i], order[j]] = [order[j], order[i]];
        const value = score();
        if (value < best - 0.001) best = value;
        else [order[i], order[j]] = [order[j], order[i]];
      }
      if (best === before) break;
    }
    return { score: best, points: order.map(i => slots[i]) };
  }
  let chosen = arrange(positions(count, false));
  if (count >= 5 && count <= 10) {
    const centered = arrange(positions(count, true));
    if (centered.score < chosen.score) chosen = centered;
  }
  return { size, points: chosen.points };
}

export function reviewLinks(decks: { deckId: string }[], pairs: ReviewPair[], strongOnly: boolean) {
  const indices = new Map(decks.map((deck, i) => [deck.deckId, i]));
  const seen = new Set<string>(), links: Link[] = [];
  for (const pair of pairs) {
    const { a, b, rating } = pair;
    if (rating !== 2 && rating !== -2 && (strongOnly || (rating !== 1 && rating !== -1))) continue;
    const left = indices.get(a), right = indices.get(b);
    if (left == null || right == null || left === right) continue;
    const key = Math.min(left,right) + "/" + Math.max(left,right);
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ from: rating > 0 ? left : right, to: rating > 0 ? right : left, strong: Math.abs(rating) === 2,
      stats: observed(pair, rating > 0 ? a : b) });
  }
  return links;
}

// Pack only the connected decks into the initial diagram. Keep editable positions
// for the others, without moving any existing work when visibility changes.
function selectionLayout(count: number, links: Link[]) {
  const active = [...new Set(links.flatMap(link => [link.from, link.to]))].sort((a,b) => a-b);
  if (!active.length || active.length === count) return layout(count, links);
  const rank = new Map(active.map((id, index) => [id, index]));
  const { size, points } = layout(active.length, links.map(link => ({
    ...link, from: rank.get(link.from)!, to: rank.get(link.to)!
  })));
  const spare: Point[] = [];
  for (let y = 154 + size/2; y <= 1070 - size/2; y += size + 24) {
    for (let x = 24 + size/2; x <= 1896 - size/2; x += size + 24) {
      if (points.every(p => Math.abs(p.x-x) > size+12 || Math.abs(p.y-y) > size+12)) spare.push({x,y});
    }
  }
  // Dense selections need smaller slots to let every hidden deck be restored.
  if (spare.length < count - active.length) return layout(count, links);
  let unused = 0;
  return { size, points: Array.from({length: count}, (_, i) => {
    const index = rank.get(i);
    return index === undefined ? spare[unused++] : points[index];
  }) };
}

export function reviewGraph(title: string, decks: { deckId: string; imageId: string; name: string }[],
  pairs: ReviewPair[], strongOnly: boolean, makeId: () => string = () => crypto.randomUUID()): CorrelationDocument {
  if (decks.length > 300) throw Error("相関図は300デッキ以内で選択してください。");
  const links = reviewLinks(decks, pairs, strongOnly);
  if (links.length > 600) throw Error("矢印は600本までです。デッキ数か表示する相性を絞ってください。");
  const { size, points } = selectionLayout(decks.length, links);
  const nodes = decks.map(({imageId}, i) => ({ id: makeId(), imageId, width: size, height: size,
    x: points[i].x - size / 2, y: points[i].y - size / 2 }));
  const edges: CorrelationEdge[] = links.map(({from,to,strong,stats}) => ({
    id: makeId(), sourceNodeId: nodes[from].id, targetNodeId: nodes[to].id,
    origin: "manual", type: "forward", label: strong ? reviewStrong : reviewMild, visible: true,
    ...stats
  }));
  return { version: 1, title, showTitle: true, showNames: true, showLabels: false, showStats: true, nodes, edges };
}

const centerOf = (n: CorrelationNode) => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 });

// Bend around intervening icons when a direct connection would run through them.
// Always derive the route from the current positions so moving icons still works.
export function reviewArrow(source: CorrelationNode, target: CorrelationNode, nodes: CorrelationNode[], strong: boolean) {
  const a = centerOf(source), b = centerOf(target);
  const length = Math.hypot(b.x - a.x,b.y - a.y);
  const middle = { x: (a.x+b.x)/2, y: (a.y+b.y)/2 };
  let via = middle, best = Infinity;
  for (const offset of [0, 90, -90, 170, -170, 250, -250, 340, -340, 450, -450]) {
    const p = { x: middle.x - (b.y-a.y)*offset/length, y: middle.y + (b.x-a.x)*offset/length };
    if (offset && (p.x < 24 || p.x > 1896 || p.y < 150 || p.y > 1056)) continue;
    let hits = 0;
    for (const n of nodes) {
      if (n === source || n === target) continue;
      const c = centerOf(n), w = n.width/2 + 15, h = n.height/2 + 15;
      if (intersects(a,p,c,w,h) || intersects(p,b,c,w,h)) hits++;
    }
    if (hits < best) { via = p; best = hits; }
    if (!hits) break;
  }
  function end(node: CorrelationNode, c: Point) {
    const dx = via.x-c.x, dy = via.y-c.y, distance = Math.hypot(dx,dy);
    const scale = Math.min(0.9, 0.5 / Math.max(Math.abs(dx)/node.width, Math.abs(dy)/node.height) + 10/distance);
    return { x:c.x+dx*scale, y:c.y+dy*scale, ux:dx/distance, uy:dy/distance, span:distance*(1-scale) };
  }
  const start = end(source,a), tip = end(target,b);
  const head = Math.min(strong ? 32 : 24, tip.span * .8);
  const x = tip.x + tip.ux*head, y = tip.y + tip.uy*head;
  const rx = tip.uy*head*.52, ry = -tip.ux*head*.52;
  const r = Math.min(48, start.span/2, (tip.span-head)/2);
  return { d: `M${start.x} ${start.y} L${via.x-r*start.ux} ${via.y-r*start.uy} Q${via.x} ${via.y} ${via.x-r*tip.ux} ${via.y-r*tip.uy} L${x} ${y}`,
    points: `${tip.x},${tip.y} ${x+rx},${y+ry} ${x-rx},${y-ry}`, label: {x:via.x,y:via.y-14},
    segments: [{ from: start, to: via }, { from: via, to: tip }] };
}
