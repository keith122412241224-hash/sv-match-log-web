import type { Metadata } from "next";

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const images = [{ url: "/icon/sv-match-log-icon.png", width: 512, height: 512, alt: "SV Match Log" }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "SV Match Log", locale: "ja_JP", type: "website", images },
    twitter: { card: "summary", title, description, images }
  };
}
