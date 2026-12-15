import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isArticleSlug, type ArticleSummary, type PublishedArticle } from "./editorial-article";

async function read(slug: string | null) {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.rpc("get_editorial_articles", { p_slug: slug })
    .abortSignal(AbortSignal.timeout(4000));
  if (error) throw new Error("自由記事を取得できませんでした。");
  return data;
}

export async function listArticles(): Promise<ArticleSummary[]> {
  return await read(null);
}

export const getArticle = cache(async (slug: string): Promise<PublishedArticle | null> =>
  isArticleSlug(slug) ? read(slug) : null
);

