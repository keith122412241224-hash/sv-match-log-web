import { DeckPortrait } from "@/components/DeckPortrait";
import { deckPortrait, deckRing } from "@/lib/deck-portraits";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { SHADOWVERSE_CLASSES } from "@/lib/constants";

export type ShadowverseClass = (typeof SHADOWVERSE_CLASSES)[number];

export function isShadowverseClass(value: string): value is ShadowverseClass {
  return SHADOWVERSE_CLASSES.includes(value as ShadowverseClass);
}

export function classIconSrc(className: string) {
  return `/classicon/${encodeURIComponent(className)}.png`;
}

export function ClassIcon({
  className,
  size = 28,
  showLabel = false,
  loading,
  imageClassName
}: {
  className: string;
  size?: number;
  showLabel?: boolean;
  loading?: "eager" | "lazy";
  imageClassName?: string;
}) {
  if (!isShadowverseClass(className)) {
    return showLabel ? <span className="text-xs text-muted">{className}</span> : null;
  }

  return (
    <span className="inline-flex items-center gap-1.5" title={className}>
      <Image
        alt={className}
        className={cn("shrink-0 rounded-full", imageClassName)}
        height={size}
        loading={loading}
        src={classIconSrc(className)}
        width={size}
      />
      {showLabel ? <span className="sr-only">{className}</span> : null}
    </span>
  );
}

export function ClassIconOnly({ className, size = 28 }: { className: string; size?: number }) {
  return <ClassIcon className={className} size={size} />;
}

export function DeckIcon({ name, className, size = 28, fallback }: {
  name: string;
  className?: string | null;
  size?: number;
  fallback?: React.ReactNode;
}) {
  const portrait = deckPortrait(name, className);
  if (!portrait) {
    if (fallback !== undefined) return fallback;
    return className ? <ClassIcon className={className} size={size} /> : null;
  }
  const { card, leader } = portrait;
  return <DeckPortrait key={card} src={`/deck-icons/${card}.webp`} size={size}
    color={deckRing[leader]} label={leader} fallback={classIconSrc(leader)} />;
}

export function DeckWithClassIcon({
  name,
  className,
  iconSize = 24,
  compact = false
}: {
  name: string;
  className: string;
  iconSize?: number;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <DeckIcon name={name} className={className} size={iconSize} />
      <span className={cn("truncate font-semibold", compact ? "text-xs" : "text-sm")}>{name}</span>
    </span>
  );
}

// Prefer a line break before the class suffix, e.g. ミッドレンジ / ナイトメア.
// Keep custom labels and shortened names intact. Very long words can still wrap.
export function DeckLabel({ name, className }: { name: string; className?: string | null }) {
  const split = className && isShadowverseClass(className) && name.endsWith(className)
    ? name.length - className.length : 0;
  return <span className="min-w-0 text-balance [overflow-wrap:anywhere] [word-break:keep-all]">
    {split > 0 ? <>{name.slice(0, split)}<wbr />{name.slice(split)}</> : name}
  </span>;
}
