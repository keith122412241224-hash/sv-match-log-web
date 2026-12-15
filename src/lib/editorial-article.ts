export type ArticleBlock =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "image"; id: string; alt: string }
  | { type: "youtube"; id: string }
  | { type: "stats"; slug: string; kind: "encounters" | "wins" | "tier" };

export type ArticleContent = {
  title: string;
  summary: string;
  cover: string | null;
  blocks: ArticleBlock[];
};

export type ArticleEditor = {
  slug: string;
  revision: number;
  active: boolean;
  draft: ArticleContent;
  publishedAt: string | null;
};
export type ArticleEntry = Pick<ArticleEditor, "slug" | "revision" | "active"> & { title: string };
export type PublishedArticle = ArticleContent & { slug: string; publishedAt: string; updatedAt: string };
export type ArticleSummary = Omit<PublishedArticle, "blocks">;

export const imageId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isArticleSlug = (slug: string) => slug.startsWith("article-") && imageId.test(slug.slice(8));
export function articleImageUrl(id: string, preview = false) {
  return "/api/report-images/" + encodeURIComponent(id) + (preview ? "?preview=1" : "");
}

export function youtubeId(input: string): string | null {
  const value = input.trim();
  const valid = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  if (valid(value)) return value;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.port || url.username || url.password) return null;
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/$/, "");
    if (host === "youtu.be") return valid(path.slice(1));
    if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) return null;
    if (path === "/watch") return valid(url.searchParams.get("v") || "");
    return valid(path.match(/^\/(?:shorts|embed|live)\/([^/]+)$/)?.[1] || "");
  } catch {
    return null;
  }
}
