import type { Metadata } from "next";
import Link from "next/link";

import { Wrap } from "@/components/ui/wrap";
import { SectionTitle } from "@/components/ui/section-title";
import { TopicMark } from "@/components/ui/topic-mark";
import { TOPICS } from "@/lib/category-meta";
import { folderHref } from "@/lib/path-utils";
import { SITE } from "@/lib/site";
import { NotFoundSearch } from "./not-found-search";

export const metadata: Metadata = {
  title: "페이지를 찾을 수 없습니다",
  robots: { index: false, follow: false },
  alternates: null,
  openGraph: { images: [] },
  twitter: { images: [] },
};

const { etc, ...NAMED_TOPICS } = TOPICS;

// 표에 없는 폴더를 묶은 "그 밖의 글" 은 폴더가 없으므로 주제 목록으로 보낸다.
const TOPIC_LINKS = [
  ...Object.entries(NAMED_TOPICS).map(([folder, topic]) => ({
    ...topic,
    href: folderHref(folder),
  })),
  { ...etc, href: "/categories" },
];

/**
 * 없는 주소의 화면. DB 를 읽지 않는다. Next 가 이 화면을 다른 모든 화면의 응답에도 담기 때문이다.
 *
 * 없는 글처럼 공개 화면 안에서 열리면 공개 레이아웃의 머리가 있고, 라우트가 없는 주소로 열리면 없다.
 * 머리가 없을 때만 블로그 이름을 보인다.
 */
export default function NotFound() {
  return (
    <>
      <div className="border-b border-line in-[.site]:hidden">
        <Wrap className="flex h-[84px] items-center phone:h-[66px]">
          <Link href="/" className="font-serif text-[23px] font-bold tracking-[-0.022em]">
            {SITE.name}
          </Link>
        </Wrap>
      </div>
      <Wrap className="pt-16 pb-[120px] in-[.site]:pb-0 phone:pt-10">
        <SectionTitle size="page">페이지를 찾을 수 없습니다</SectionTitle>
        <p className="mt-2.5 text-[18px] text-mut">
          주소가 바뀌었거나 없는 페이지입니다. <span className="noscript:hidden">낱말로 찾거나 </span>주제에서 골라
          보세요.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <NotFoundSearch />
          <Link href="/posts/latest" className="font-semibold text-link underline underline-offset-[6px]">
            모든 글 보기
          </Link>
          <Link href="/" className="font-semibold text-link underline underline-offset-[6px]">
            첫 화면으로 가기
          </Link>
        </div>

        <section className="mt-16">
          <SectionTitle size="aside">주제</SectionTitle>
          <ul className="grid grid-cols-3 gap-x-12 tablet:grid-cols-2 phone:grid-cols-1">
            {TOPIC_LINKS.map((topic) => (
              <li key={topic.href} className="border-b border-line">
                <Link
                  href={topic.href}
                  className="flex min-h-12 items-center gap-3 text-[16px] decoration-amber decoration-2 underline-offset-[6px] hover:underline"
                >
                  <TopicMark color={topic.color} />
                  {topic.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </Wrap>
    </>
  );
}
