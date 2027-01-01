// Historical releases and personal match labels can predate the catalog rename.
// Resolve only whole standard deck names. User-entered build names and the
// original text in reports and saved evaluations are never rewritten.
const previousNames = new Map([
  ["人形ネメシス", "N人形ネメシス"],
  ["アーティファクトネメシス", "人形AFネメシス"],
]);

export function currentDeckName(name: string, className?: string | null): string {
  if (className && className !== "ネメシス") return name;
  return previousNames.get(name) ?? name;
}

export function withCurrentDeckName<T extends { name: string; className?: string | null; class_name?: string | null }>(deck: T): T {
  const name = currentDeckName(deck.name, deck.className ?? deck.class_name);
  return name === deck.name ? deck : { ...deck, name };
}

export function mentionsDeck(text: string, name: string) {
  const current = currentDeckName(name);
  if (text.includes(current)) return true;
  for (const [former, renamed] of previousNames) {
    if (current === renamed && text.includes(former)) return true;
  }
  return false;
}
