import type { Metadata } from "next";
import { env } from "@/env";
import { PAGES, shareTitle } from "@/lib/site";
import { getDisplayYear } from "@/lib/date-utils";
import { isBuildPrerender } from "@/lib/build-prerender";
import { fetchGitHubProfile } from "@/services/GitHubProfileService";
import { createDefaultStatsService } from "@/services/StatsService";
import { ProfileCard } from "@/components/about/ProfileCard";
import { SiteStats } from "@/components/about/SiteStats";
import { StackGrid, STACK } from "@/components/about/StackGrid";
import { LinksGrid } from "@/components/about/LinksGrid";
import "./about.css";

export const revalidate = 3600;

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  title: PAGES.about.title,
  description: PAGES.about.description,
  alternates: {
    canonical: `${siteUrl}/about`,
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: shareTitle(PAGES.about.title),
    description: PAGES.about.description,
    url: `${siteUrl}/about`,
    type: "website",
  },
};

interface SectionProps {
  idx: string;
  label: string;
  right?: string;
  children: React.ReactNode;
}

function Section({ idx, label, right, children }: SectionProps) {
  return (
    <section className="ab-section">
      <div className="ab-section-head">
        <span className="h2">
          <span className="idx">{idx}</span>
          <span>{label}</span>
        </span>
        {right && <span className="right">{right}</span>}
      </div>
      {children}
    </section>
  );
}

export default async function AboutPage() {
  if (isBuildPrerender()) return null;

  const [profile, stats] = await Promise.all([
    fetchGitHubProfile(env.GITHUB_TOKEN),
    createDefaultStatsService().getAboutStats(),
  ]);

  return (
    <div className="ab-shell">
      <header className="ab-subhero">
        <div className="ab-container">
          <span className="ab-eyebrow">ABOUT</span>
          <h1 className="ab-title">FOS Study</h1>
          <p className="ab-meta">
            한 명의 백엔드 엔지니어가 매일 쌓는 학습 노트.
            공부하면서 기록하고, 기록하면서 다시 배웁니다.
          </p>
        </div>
      </header>
      <main className="ab-container">
        <Section idx="01" label="profile">
          <ProfileCard {...profile} />
        </Section>
        <Section idx="02" label="site stats" right="snapshot">
          <SiteStats {...stats} />
        </Section>
        <Section idx="03" label="stack" right={`${STACK.length} packages`}>
          <StackGrid />
        </Section>
        <Section idx="04" label="links" right="external">
          <LinksGrid />
        </Section>
        <div className="ab-end">
          <span>fos-blog · /about</span>
          <span>© {getDisplayYear()} jon890</span>
        </div>
      </main>
    </div>
  );
}
