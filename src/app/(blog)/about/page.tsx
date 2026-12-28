import type { Metadata } from "next";
import type { ReactNode } from "react";
import { env } from "@/env";
import { PAGES, shareTitle } from "@/lib/site";
import { isBuildPrerender } from "@/lib/build-prerender";
import { readGitHubToken } from "@/infra/github/token";
import { fetchGitHubProfile } from "@/services/GitHubProfileService";
import { createDefaultStatsService } from "@/services/StatsService";
import { ProfileCard } from "@/components/about/ProfileCard";
import { SiteStats } from "@/components/about/SiteStats";
import { StackGrid } from "@/components/about/StackGrid";
import { LinksGrid } from "@/components/about/LinksGrid";
import { FieldSection } from "@/components/ui/field-section";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";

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

/** 왼쪽에 제목, 오른쪽에 내용을 둔다. 좁은 화면에서는 위아래로 놓인다. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[220px_minmax(0,1fr)] gap-x-[72px] gap-y-5 border-t-2 border-ink pt-7 pb-16 tablet:grid-cols-1 phone:pb-12">
      <SectionTitle className="mb-0 text-[25px] leading-[1.4]">{title}</SectionTitle>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function AboutPage() {
  if (isBuildPrerender()) return null;

  const [profile, stats] = await Promise.all([
    fetchGitHubProfile(await readGitHubToken()),
    createDefaultStatsService().getAboutStats(),
  ]);

  return (
    <>
      <FieldSection as="header">
        <Wrap className="pt-[148px] pb-16 phone:pt-[110px] phone:pb-11">
          <h1 className="text-[54px] leading-[1.3] phone:text-[36px]">
            왜 그렇게 돌아가는지 <br />
            끝까지 따라갑니다
          </h1>
          <p className="mt-5 max-w-[35em] text-[19px] leading-[1.65] font-medium text-on-field-mut phone:text-[17px]">
            FOS Study는 백엔드 개발자가 쓰는 기술 블로그입니다. 데이터베이스와 자바에서 시작해 지금은 쿠버네티스와 모델
            서빙까지 다룹니다.
          </p>
        </Wrap>
      </FieldSection>
      <Wrap className="pt-16 phone:pt-11">
        <Section title="쓰는 사람">
          <ProfileCard {...profile} />
        </Section>
        <Section title="글을 쓰는 이유">
          <div className="max-w-[40em] space-y-[1.1em] text-[18px] leading-[1.88] phone:text-[17px]">
            <p>공부하면서 기록하고, 기록하면서 다시 배웁니다.</p>
            <p>
              일하다 막힌 문제는 원인을 찾은 과정을 적고, 새로 배운 개념은 이미 아는 것에 빗대어 적습니다. 실제로 재 본
              것은 조건과 결과를 함께 남깁니다.
            </p>
            <p>틀린 내용이 있으면 댓글로 알려 주세요. 확인하고 고치겠습니다.</p>
          </div>
        </Section>
        <Section title="블로그 현황">
          <SiteStats {...stats} />
        </Section>
        <Section title="이 블로그를 만든 기술">
          <StackGrid />
        </Section>
        <Section title="다른 곳">
          <LinksGrid />
        </Section>
      </Wrap>
    </>
  );
}
