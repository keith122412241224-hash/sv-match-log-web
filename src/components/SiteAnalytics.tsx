"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Analytics } from "@vercel/analytics/react";
import type { BeforeSendEvent } from "@vercel/analytics";
import { guideSlugs } from "@/lib/deck-guide-paths";
import { imageId } from "@/lib/editorial-article";
import { deckComparison } from "@/lib/deck-comparison";

const fixedPaths = new Set([
  "/", "/guide", "/guest", "/privacy", "/terms", "/matches", "/decks", "/analysis", "/matrix", "/environment",
  "/meta", "/matchups", "/reports", "/cards"
]);
const guides = new Set(Object.values(guideSlugs).map(slug => "/deck-guides/" + slug));
const categories = new Set(["/tier", "/reports/detail", "/deck-guides/detail"]);

// Resolve the same view as the home page. A repeated view parameter is an array
// on the server and does not select the full Tier table.
function pagePath(path: string, params: Pick<URLSearchParams, "getAll">) {
  if (path === "/") {
    const views = params.getAll("view");
    return views.length === 1 && views[0] === "tier" ? "/tier" : "/";
  }
  if (fixedPaths.has(path)) return path;
  if (guides.has(path)) return "/deck-guides/detail";
  const report = /^\/reports\/(?:article-|\d{4}-\d{2}-\d{2}-)(.+)$/.exec(path);
  if (path === deckComparison.path || (report && imageId.test(report[1]))) return "/reports/detail";
  return null;
}

export function filterPageview(event: BeforeSendEvent) {
  if (event.type !== "pageview") return null;
  try {
    const url = new URL(event.url);
    if (url.origin !== window.location.origin || url.username || url.password) return null;
    const path = categories.has(url.pathname) ? url.pathname : pagePath(url.pathname, url.searchParams);
    if (!path) return null;
    // The script can append document.referrer separately after beforeSend.
    if (document.referrer) {
      const ref = new URL(document.referrer);
      if (!["https:", "http:"].includes(ref.protocol) || ref.username || ref.password || ref.search || ref.hash || ref.pathname !== "/") return null;
    }
    return { type: event.type, url: url.origin + path };
  } catch {
    return null;
  }
}

function MeasuredPage() {
  const pathname = usePathname();
  const params = useSearchParams();
  const path = pagePath(pathname, params);
  if (!path) return null;
  // Provide both fields explicitly so route inference cannot expose slugs or
  // search values. A different detail page still counts as a new view.
  return <Analytics key={pathname} framework="next" route={path} path={path} beforeSend={filterPageview}
    basePath={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH}
    configString={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG} />;
}

export function SiteAnalytics() {
  return <Suspense fallback={null}><MeasuredPage /></Suspense>;
}
