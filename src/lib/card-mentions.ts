import catalog from "@/data/card-index.json";
import { SHADOWVERSE_CLASSES } from "./constants";
import type { SearchCard } from "./card-search";

const official = new Map<string, SearchCard[]>();
const short = new Map<string, SearchCard[]>();

function add(index: Map<string, SearchCard[]>, name: string, card: SearchCard) {
  const entries = index.get(name) ?? [];
  if (!entries.includes(card)) entries.push(card);
  index.set(name, entries);
}

// Preserve printings and names shared by several cards. Never pick one by rank.
for (const card of catalog.cards) {
  add(official, card.name, card);
  const dot = card.name.indexOf("・");
  if (dot >= 0) {
    const character = card.name.slice(dot + 1);
    add(short, character, card);
    for (const name of character.split("＆")) if (name.length >= 2) add(short, name, card);
    add(short, card.name.replaceAll("・", ""), card);
  }
}

// Additional abbreviations used in published deck guides and tournament reports.
for (const [label, name] of [["相棒犬", "伝心の相棒犬"], ["キマイラ", "劫焔のキマイラ"]]) {
  for (const card of official.get(name) ?? []) add(short, label, card);
}

export function namedCards(name: string): readonly SearchCard[] {
  return official.get(name) ?? [];
}

const quotedOnly = new Set([
  "ニーゲルヘリア", "アズヴォルト", "ライフ", "エース", "キット", "ブレイク", "レギオン", "フォー", "過剰反応",
]);
const labels = [...new Set([...official.keys(), ...short.keys()])].sort((a, b) => b.length - a.length);
const escapePattern = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Ignore URLs as a unit, match the longest name at each position, and leave
// the original punctuation and line breaks in the surrounding text.
const names = new RegExp("https?://[^\\s「」『』。、]+|(" + labels.map(escapePattern).join("|") + ")", "gu");
const katakana = /[ァ-ヺー]/u;

function standalone(text: string, at: number, name: string) {
  const left = text[at - 1] ?? "";
  const right = text[at + name.length] ?? "";
  if ((left === "「" && right === "」") || (left === "『" && right === "』") ||
      (left === "【" && right === "】") || name === text) return true;
  if (quotedOnly.has(name) || (!official.has(name) && name.length < 3)) return false;
  if (SHADOWVERSE_CLASSES.some(leader => text.startsWith(leader, at + name.length))) return false;
  // ナイトメア, スペルキマイラ and クキシロビショップ are not card references.
  if (katakana.test(left) && katakana.test(name[0])) return false;
  if (katakana.test(right) && katakana.test(name[name.length - 1])) return false;
  return true;
}

export type Mention = { label: string; ids: number[] };

export function splitCardNames(text: string): (string | Mention)[] {
  const parts: (string | Mention)[] = [];
  let offset = 0;
  for (const match of text.matchAll(names)) {
    const label = match[1];
    if (!label || !standalone(text, match.index, label)) continue;
    const matches = official.get(label) ?? short.get(label);
    if (!matches?.length) continue;
    if (offset < match.index) parts.push(text.slice(offset, match.index));
    parts.push({ label, ids: matches.map(c => c.id) });
    offset = match.index + label.length;
  }
  if (offset < text.length) parts.push(text.slice(offset));
  return parts;
}
