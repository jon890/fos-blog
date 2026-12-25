import { NextResponse } from "next/server";
import { createDefaultRSSService } from "@/services";
import { escapeXml } from "@/lib/xml";
import { SITE } from "@/lib/site";
import { env } from "@/env";
import { isBuildPrerender } from "@/lib/build-prerender";

export const runtime = "nodejs";
export const revalidate = 600;

const SITE_URL = env.NEXT_PUBLIC_SITE_URL;
const MAX_DESCRIPTION_LENGTH = 300;

/** 저장된 요약은 이미 평문이다. 마크다운으로 다시 읽으면 `user_id` 나 `COUNT(*)` 의 기호가 지워진다. */
function truncateDescription(description: string): string {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `${description.slice(0, MAX_DESCRIPTION_LENGTH).trim()}...`
    : description;
}

export async function GET() {
  if (isBuildPrerender()) return new NextResponse(null);

  const rss = createDefaultRSSService();
  const posts = await rss.getRecentForFeedLite({ limit: 50 });

  const items = posts
    .map((p) => {
      const url = `${SITE_URL}/posts/${p.path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
      const desc = truncateDescription(p.description ?? "");
      const pubDate = (p.createdAt ?? new Date()).toUTCString();
      return `
    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(p.category)}</category>
      <description>${escapeXml(desc)}</description>
    </item>`;
    })
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE.name)}</title>
    <link>${escapeXml(SITE_URL)}</link>
    <description>${escapeXml(SITE.description)}</description>
    <language>ko-KR</language>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
    <atom:link href="${escapeXml(SITE_URL)}/rss.xml" rel="self" type="application/rss+xml" />${items}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400",
    },
  });
}
