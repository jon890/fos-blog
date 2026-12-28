"use client";

import { memo, useMemo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Wrap } from "@/components/ui/wrap";
import type { TopicKey } from "@/lib/category-meta";
import type { ArchivePost, FolderLink, TopicLink } from "./archive";
import { MonthlyPosts } from "./MonthlyPosts";
import { TopicNav } from "./TopicNav";
import { useArchiveSearch } from "./useArchiveSearch";
import { useArchiveView, ViewSwitch } from "./ViewSwitch";

/** 낱말을 치는 동안 글자마다 목록 전체를 다시 그리지 않게 한다. */
const PostList = memo(MonthlyPosts);

interface PostArchiveProps {
  /** 화면 제목과 설명 */
  heading: ReactNode;
  /** 이 화면의 모든 글. 쓴 날짜의 역순 */
  posts: ArchivePost[];
  topics: TopicLink[];
  total: number;
  current: TopicKey | "all";
  currentType?: "page" | "true";
  /** 찾기 입력칸의 안내 문구 */
  searchHint?: string;
  /** 지금 주제에 든 폴더와 지금 화면의 폴더 주소 */
  topicFolders?: FolderLink[];
  currentHref?: string;
  /** 목록 위에 놓을 하위 폴더. 낱말로 찾는 동안에는 결과가 바로 보이게 숨긴다 */
  intro?: ReactNode;
  /** 글을 주제별로 묶은 소개 글. 같은 글이 두 번 나오지 않게 달별 목록과 번갈아 보인다 */
  guide?: ReactNode;
}

/** 주제를 고르고 낱말로 찾는 달별 글 목록. 최신 글과 주제 화면이 쓴다. */
export function PostArchive({
  heading,
  posts,
  topics,
  total,
  current,
  currentType = "page",
  searchHint = "제목이나 내용으로 찾기",
  topicFolders,
  currentHref,
  intro,
  guide,
}: PostArchiveProps) {
  const { query, setQuery, status, result, retry } = useArchiveSearch();
  const [view, setView] = useArchiveView();
  const shown = useMemo(
    () => (result ? posts.filter(({ path }) => result.paths.has(path)) : posts),
    [posts, result],
  );
  const failed = status === "error";
  const guideShown = Boolean(guide) && status === "idle" && view === "guide";

  return (
    <Wrap className="grid grid-cols-[220px_minmax(0,1fr)] gap-x-[72px] pt-16 narrow:grid-cols-[minmax(0,1fr)] phone:pt-10">
      <header className="col-span-full mb-10">
        {heading}
        <SearchField
          label="글 찾기"
          placeholder={searchHint}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          enterKeyHint="search"
          className="mt-[22px]"
        />
      </header>
      <TopicNav
        topics={topics}
        total={total}
        current={current}
        currentType={currentType}
        query={query.trim()}
        folders={topicFolders}
        currentHref={currentHref}
      />
      <div>
        {status === "idle" && intro}
        {status === "idle" && guide && <ViewSwitch view={view} onChange={setView} count={posts.length} />}
        {guideShown && guide}
        <p role="status" className={status === "idle" ? "sr-only" : "pb-6 text-[15px] text-mut"}>
          {status === "searching" && "찾는 중입니다."}
          {status === "done" && `맞는 글 ${shown.length}편`}
        </p>
        {failed && (
          <div role="alert" className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
            <p>글을 찾지 못했습니다. 잠시 뒤에 다시 시도해 주세요.</p>
            <Button variant="outline" onClick={retry}>
              다시 찾기
            </Button>
          </div>
        )}
        {status === "done" && shown.length === 0 && (
          <p className="py-10 text-mut">맞는 글이 없습니다. 낱말을 줄이거나 다른 주제를 골라 보세요.</p>
        )}
        {status === "idle" && posts.length === 0 && <p className="py-10 text-mut">아직 등록된 글이 없습니다.</p>}
        {!failed && (
          // 자바스크립트를 끈 방문자는 보기를 바꿀 수 없으므로 두 목록을 모두 보인다.
          <div className={guideShown ? "hidden noscript:block" : undefined}>
            <PostList posts={shown} words={result?.words} />
          </div>
        )}
      </div>
    </Wrap>
  );
}
