import type { MetadataRoute } from "next";
import { env } from "@/env";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = env.NEXT_PUBLIC_SITE_URL;

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/og/"],
        // 화면의 CSS 와 JS 가 있는 /_next/ 는 막지 않는다. 막으면 검색엔진이 화면을 제대로 그리지 못한다.
        disallow: ["/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
