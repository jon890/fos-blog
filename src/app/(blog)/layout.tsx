import type { Metadata } from "next";
import Script from "next/script";
import { env } from "@/env";
import { OG_WIDTH, OG_HEIGHT } from "@/lib/og";
import { AUTHOR, OPEN_GRAPH_COMMON, SITE } from "@/lib/site";
import { Header } from "@/components/Header";
import { SiteFooter } from "@/components/SiteFooter";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: SITE.title,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    "개발",
    "프로그래밍",
    "학습",
    "블로그",
    "JavaScript",
    "TypeScript",
    "Java",
    "Spring",
    "React",
    "Next.js",
    "알고리즘",
    "자료구조",
    "DevOps",
    "데이터베이스",
  ],
  authors: [{ name: AUTHOR.name, url: AUTHOR.url }],
  creator: AUTHOR.name,
  publisher: SITE.name,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    ...OPEN_GRAPH_COMMON,
    type: "website",
    url: siteUrl,
    title: SITE.title,
    description: SITE.description,
    images: [
      {
        url: `${siteUrl}/opengraph-image`,
        width: OG_WIDTH,
        height: OG_HEIGHT,
        type: "image/png",
        alt: SITE.title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE.title,
    description: SITE.description,
    images: [`${siteUrl}/opengraph-image`],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    ...(env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION && {
      other: { "naver-site-verification": env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION },
    }),
  },
  alternates: {
    canonical: siteUrl,
    types: {
      "application/rss+xml": [{ url: "/rss.xml", title: `${SITE.name} RSS` }],
    },
  },
};

export default function BlogLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const adsenseId = env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID;

  return (
    <>
      {adsenseId && <meta name="google-adsense-account" content={adsenseId} />}
      {adsenseId && (
        <Script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseId}`}
          crossOrigin="anonymous"
          strategy="afterInteractive"
        />
      )}
      <div className="site relative min-h-screen">
        <Header />
        <main>{children}</main>
        <SiteFooter />
      </div>
    </>
  );
}
