import type { Metadata } from "next";
import { env } from "@/env";
import { PAGES, shareTitle } from "@/lib/site";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  title: PAGES.contact.title,
  description: PAGES.contact.description,
  alternates: {
    canonical: `${siteUrl}/contact`,
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: shareTitle(PAGES.contact.title),
    description: PAGES.contact.description,
    url: `${siteUrl}/contact`,
    type: "website",
  },
};

const ROW =
  "grid grid-cols-[220px_minmax(0,1fr)] gap-x-[72px] gap-y-3 border-t-2 border-ink pt-7 pb-14 tablet:grid-cols-1 phone:pb-11";
const CONTACT_LINK =
  "text-[21px] font-semibold text-link underline underline-offset-[6px] hover:decoration-2 phone:text-[18px]";

export default function ContactPage() {
  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-14 phone:mb-10">
        <SectionTitle size="page">{PAGES.contact.title}</SectionTitle>
        <p className="mt-2.5 text-[18px] text-mut">{PAGES.contact.description}</p>
      </header>

      <section className={ROW}>
        <SectionTitle className="mb-0 text-[25px] leading-[1.4]">이메일</SectionTitle>
        <div>
          <a href="mailto:jon89071@gmail.com" className={CONTACT_LINK}>
            jon89071@gmail.com
          </a>
          <p className="mt-3">개인정보 관련 문의 및 기타 사항은 이메일로 연락해 주세요.</p>
          <p className="text-mut">평일 기준 2~3일 내에 답변드립니다.</p>
        </div>
      </section>

      <section className={ROW}>
        <SectionTitle className="mb-0 text-[25px] leading-[1.4]">GitHub Issues</SectionTitle>
        <div>
          <a
            href="https://github.com/jon890/fos-study/issues"
            target="_blank"
            rel="noopener noreferrer"
            className={CONTACT_LINK}
          >
            github.com/jon890/fos-study/issues
            <span className="sr-only"> (새 창에서 열림)</span>
          </a>
          <p className="mt-3">블로그 콘텐츠의 오류 제보나 주제 제안은 GitHub Issues를 이용해 주세요.</p>
        </div>
      </section>
    </Wrap>
  );
}
