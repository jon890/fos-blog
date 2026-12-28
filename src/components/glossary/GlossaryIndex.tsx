"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { PostDate } from "@/components/ui/post-date";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/utils";

const KOREAN_INITIALS = [
  "ㄱ",
  "ㄲ",
  "ㄴ",
  "ㄷ",
  "ㄸ",
  "ㄹ",
  "ㅁ",
  "ㅂ",
  "ㅃ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅉ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
] as const;

const ENGLISH_INITIALS = Array.from({ length: 26 }, (_, index) =>
  String.fromCharCode(65 + index),
);
const INDEX_ORDER: readonly string[] = [...KOREAN_INITIALS, ...ENGLISH_INITIALS];
const INITIAL_MENTION_COUNT = 5;

const TEXT_LINK = "font-semibold text-link underline underline-offset-[6px]";

export type GlossarySearchMetadata = {
  id: string;
  term: string;
  fullName: string | null;
  aliases: string[];
  summary: string;
};

export type GlossaryMentionView = {
  pageType: "post" | "category-readme";
  pageTitle: string;
  /** ISO 시각 */
  updatedAt: string | null;
  url: string;
};

export type GlossaryReferenceView = {
  label: string;
  url: string;
};

export type GlossaryIndexItem = {
  metadata: GlossarySearchMetadata;
  description: ReactNode;
  mentions: GlossaryMentionView[];
  references: GlossaryReferenceView[];
};

type GlossaryIndexProps = {
  items: GlossaryIndexItem[];
};

export function GlossaryIndex({ items }: GlossaryIndexProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // 누른 단추가 사라지므로 포커스를 검색칸으로 옮긴다
  const clearQuery = () => {
    setQuery("");
    inputRef.current?.focus();
  };
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  const visibleItems = useMemo(() => {
    const filteredItems = normalizedQuery
      ? items.filter(({ metadata }) =>
          [
            metadata.term,
            metadata.fullName ?? "",
            ...metadata.aliases,
            metadata.summary,
          ].some((value) =>
            value.toLocaleLowerCase("ko-KR").includes(normalizedQuery),
          ),
        )
      : items;

    return [...filteredItems].sort((left, right) =>
      left.metadata.term.localeCompare(right.metadata.term, "ko-KR", {
        sensitivity: "base",
      }),
    );
  }, [items, normalizedQuery]);

  const indexTargets = useMemo(() => {
    const firstTermByInitial = new Map<string, string>();
    for (const { metadata } of visibleItems) {
      const initial = getIndexInitial(metadata.term);
      if (initial && !firstTermByInitial.has(initial)) {
        firstTermByInitial.set(initial, metadata.id);
      }
    }

    return INDEX_ORDER.flatMap((initial) => {
      const id = firstTermByInitial.get(initial);
      return id ? [{ initial, id }] : [];
    });
  }, [visibleItems]);

  if (items.length === 0) {
    return (
      <Notice title="아직 등록된 용어가 없습니다">
        <p>
          글에 나오는 전문 용어의 뜻을 모아 두는 곳입니다. 용어가 등록되면 뜻과 함께 그 용어가 쓰인 글을 여기에서 찾을 수
          있습니다.
        </p>
        <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/posts/latest" className={TEXT_LINK}>
            모든 글 보기
          </Link>
          <Link href="/categories" className={TEXT_LINK}>
            주제에서 찾기
          </Link>
        </p>
      </Notice>
    );
  }

  return (
    <div>
      <SearchField
        ref={inputRef}
        label="용어 검색"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="용어나 별칭, 뜻으로 찾기"
        autoComplete="off"
      />
      <div className="mt-3 flex min-h-[1.7em] gap-x-4 text-[15px] text-mut">
        <p aria-live="polite" aria-atomic="true">
          {normalizedQuery ? `${visibleItems.length}개의 검색 결과` : `전체 ${items.length}개 용어`}
        </p>
        {query && visibleItems.length > 0 ? (
          <button type="button" onClick={clearQuery} className="text-link underline underline-offset-[5px]">
            검색어 지우기
          </button>
        ) : null}
      </div>

      {visibleItems.length === 0 ? (
        <Notice title="검색 결과가 없습니다">
          <p>다른 용어나 별칭을 입력하거나 검색어를 지워 전체 목록을 확인하세요.</p>
          <Button variant="outline" className="mt-5" onClick={clearQuery}>
            전체 용어 보기
          </Button>
        </Notice>
      ) : (
        <div className="mt-10 grid grid-cols-[220px_minmax(0,1fr)] gap-x-[72px] gap-y-8 narrow:grid-cols-[minmax(0,1fr)]">
          <div className="sticky top-[calc(var(--stuck-head)+24px)] self-start narrow:static">
            {indexTargets.length > 0 ? (
              <nav aria-label="용어 색인">
                <ul className="flex flex-wrap gap-1">
                  {indexTargets.map(({ initial, id }) => (
                    <li key={initial}>
                      <a
                        href={`#${id}`}
                        onClick={() => focusTermHeading(id)}
                        className="grid size-11 place-items-center border border-line font-semibold hover:border-ink hover:bg-ink hover:text-bg"
                      >
                        {initial}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
          <div className="border-t-2 border-ink">
            {visibleItems.map((item) => (
              <GlossaryEntry key={item.metadata.id} item={item} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GlossaryEntry({ item }: { item: GlossaryIndexItem }) {
  const [mentionsExpanded, setMentionsExpanded] = useState(false);
  const { metadata, description, mentions, references } = item;
  const hiddenMentionCount = mentions.length - INITIAL_MENTION_COUNT;

  return (
    <article className="border-b border-line py-9 first:pt-7 phone:py-7">
      <h2
        id={metadata.id}
        tabIndex={-1}
        className="scroll-mt-[calc(var(--stuck-head)+24px)] text-[27px] leading-[1.4] phone:text-[24px]"
      >
        {metadata.term}
      </h2>
      {metadata.fullName ? <p className="text-[16px] text-mut">{metadata.fullName}</p> : null}
      {metadata.aliases.length > 0 ? (
        <p className="text-[16px] text-mut">다른 이름: {metadata.aliases.join(", ")}</p>
      ) : null}
      <p className="mt-3 max-w-[40em] text-[18px] font-medium phone:text-[17px]">{metadata.summary}</p>

      {/* 설명 안의 소제목이 용어 이름보다 크지 않게 한다. markdown.css 의 규칙이 층 밖에 있어 ! 가 필요하다 */}
      <div className="mt-3 max-w-[720px] [&_.markdown]:text-[17px] [&_.markdown]:leading-[1.8] [&_.markdown_h2]:mt-7! [&_.markdown_h2]:mb-3! [&_.markdown_h2]:text-[21px]!">
        {description}
      </div>

      {references.length > 0 ? (
        <section className="mt-7" aria-labelledby={`${metadata.id}-references`}>
          <h3 id={`${metadata.id}-references`} className="text-[18px]">
            참고 자료
          </h3>
          <ul className="mt-1.5 space-y-1 text-[16px]">
            {references.map((reference) => (
              <li key={reference.url}>
                <a
                  href={reference.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link underline underline-offset-[5px] hover:decoration-2"
                >
                  {reference.label}
                  <span className="sr-only"> (새 창에서 열림)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {mentions.length > 0 ? (
        <section className="mt-7" aria-labelledby={`${metadata.id}-mentions`}>
          <div className="flex items-baseline gap-3 border-b border-ink pb-2">
            <h3 id={`${metadata.id}-mentions`} className="text-[18px]">
              이 용어가 쓰인 곳
            </h3>
            <span className="text-[15px] text-mut">{mentions.length}곳</span>
          </div>
          <ul>
            {mentions.map((mention, index) => (
              <li
                key={`${mention.pageType}:${mention.url}:${index}`}
                // 자바스크립트를 끄면 펼칠 수 없으므로 모두 보인다.
                className={cn(
                  "border-b border-line",
                  !mentionsExpanded && index >= INITIAL_MENTION_COUNT && "hidden noscript:block",
                )}
              >
                <Link
                  href={mention.url}
                  className="group flex items-baseline justify-between gap-x-6 py-2.5 text-[16px] phone:flex-col"
                >
                  <span className="decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
                    {mention.pageTitle}
                    {mention.pageType === "category-readme" ? <span className="text-mut"> (폴더 소개)</span> : null}
                  </span>
                  <PostDate value={mention.updatedAt} className="shrink-0 text-[15px] text-mut" />
                </Link>
              </li>
            ))}
          </ul>
          {hiddenMentionCount > 0 ? (
            <button
              type="button"
              onClick={() => setMentionsExpanded((expanded) => !expanded)}
              aria-expanded={mentionsExpanded}
              className={`mt-3 text-[16px] noscript:hidden ${TEXT_LINK}`}
            >
              {mentionsExpanded ? "최근 5개만 보기" : `${hiddenMentionCount}개 더 보기`}
            </button>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}

/** 보일 용어가 없을 때의 안내 */
function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-10 border-t-2 border-ink pt-7">
      <h2 className="text-[25px] leading-[1.4]">{title}</h2>
      <div className="mt-2 max-w-[40em] text-mut">{children}</div>
    </div>
  );
}

function getIndexInitial(term: string): string | null {
  const firstCharacter = term.trim().charAt(0);
  if (!firstCharacter) return null;

  const code = firstCharacter.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return KOREAN_INITIALS[Math.floor((code - 0xac00) / 588)] ?? null;
  }

  const latinInitial = firstCharacter.toLocaleUpperCase("en-US");
  return /^[A-Z]$/.test(latinInitial) ? latinInitial : null;
}

function focusTermHeading(id: string) {
  document.getElementById(id)?.focus({ preventScroll: true });
}
