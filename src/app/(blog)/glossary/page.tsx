import type { Metadata } from "next";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  GlossaryIndex,
  type GlossaryIndexItem,
} from "@/components/glossary/GlossaryIndex";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";
import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { PAGES, shareTitle } from "@/lib/site";
import { isBuildPrerender } from "@/lib/build-prerender";
import { createGlossaryService, type GlossaryPageTerm } from "@/services";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const revalidate = 60;

const PAGE_METADATA: Metadata = {
  title: PAGES.glossary.title,
  description: PAGES.glossary.description,
  alternates: {
    canonical: `${siteUrl}/glossary`,
  },
  openGraph: {
    title: shareTitle(PAGES.glossary.title),
    description: PAGES.glossary.description,
    url: `${siteUrl}/glossary`,
    type: "website",
  },
};

/** 용어가 없으면 안내 문구만 있는 화면이라 색인에서 뺀다. sitemap 도 같은 조회로 정한다. */
export async function generateMetadata(): Promise<Metadata> {
  if (isBuildPrerender()) return PAGE_METADATA;

  const termCount = await getRepositories().glossary.countTerms();
  return termCount > 0 ? PAGE_METADATA : { ...PAGE_METADATA, robots: { index: false, follow: true } };
}

export default async function GlossaryPage() {
  if (isBuildPrerender()) return null;

  const { terms } = await createGlossaryService().getGlossaryPageData();
  const items = await Promise.all(terms.map(renderGlossaryItem));
  const mentionedPageCount = new Set(
    terms.flatMap((term) =>
      term.mentions.map(
        (mention) => `${mention.pageType}:${mention.pagePath}`,
      ),
    ),
  ).size;

  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-8">
        <SectionTitle size="page">{PAGES.glossary.title}</SectionTitle>
        <p className="mt-2.5 text-[18px] text-mut">
          {PAGES.glossary.description}
          {mentionedPageCount > 0 && ` 용어가 쓰인 글과 폴더 소개는 모두 ${mentionedPageCount}곳입니다.`}
        </p>
      </header>

      <GlossaryIndex items={items} />
    </Wrap>
  );
}

async function renderGlossaryItem(term: GlossaryPageTerm): Promise<GlossaryIndexItem> {
  const description = await MarkdownRenderer({
    content: term.description,
    basePath: "",
    enableGlossary: false,
  });

  return {
    metadata: {
      id: term.id,
      term: term.term,
      fullName: term.fullName,
      aliases: term.aliases,
      summary: term.summary,
    },
    description,
    references: term.references,
    mentions: term.mentions.map((mention) => ({
      pageType: mention.pageType,
      pageTitle: mention.pageTitle,
      updatedAt: mention.pageUpdatedAt?.toISOString() ?? null,
      url: mention.url,
    })),
  };
}
