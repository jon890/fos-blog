"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PostData } from "@/infra/db/types";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { BackToTopButton } from "./BackToTopButton";
import { postHref } from "./lists/archive";
import { PostArt } from "./lists/PostArt";
import { PostRowSkeleton } from "./lists/PostRowSkeleton";
import { Button } from "./ui/button";
import { PostMeta } from "./ui/post-meta";
import { PostRow } from "./ui/post-row";

const PAGE_SIZE = DEFAULT_PAGE_SIZE;

export type PostItem = PostData & {
  visitCount: number;
  /** 서버가 isNewPost 로 정한다 */
  isNew: boolean;
};

interface PostsInfiniteListProps {
  initialItems: PostItem[];
  initialOffset: number;
  initialHasMore: boolean;
}

/** 많이 읽은 순서의 글 목록. 아래로 내리면 다음 글을 이어서 불러온다. */
export function PostsInfiniteList({ initialItems, initialOffset, initialHasMore }: PostsInfiniteListProps) {
  const [items, setItems] = useState<PostItem[]>(initialItems);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "done">(initialHasMore ? "idle" : "done");
  const [nextOffset, setNextOffset] = useState(initialOffset);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const loadMore = useCallback(async () => {
    if (statusRef.current === "loading" || statusRef.current === "done") return;
    // 다시 그리기 전에 겹친 호출도 막도록 ref 를 먼저 바꾼다.
    statusRef.current = "loading";
    setStatus("loading");

    try {
      const res = await fetch(`/api/posts/popular?limit=${PAGE_SIZE}&offset=${nextOffset}`);
      if (!res.ok) {
        setStatus("error");
        return;
      }

      const data = await res.json();

      // 요청 사이에 순위가 바뀌면 이미 표시한 글이 다음 쪽에 다시 온다.
      setItems((prev) => {
        const shown = new Set(prev.map((item) => item.path));
        return [...prev, ...data.items.filter((item: PostItem) => !shown.has(item.path))];
      });

      setNextOffset(data.nextOffset);
      setStatus(data.hasMore ? "idle" : "done");
    } catch {
      setStatus("error");
    }
  }, [nextOffset]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "200px" },
    );
    observerRef.current.observe(sentinel);

    return () => {
      observerRef.current?.disconnect();
    };
  }, [loadMore]);

  return (
    <div>
      <ol>
        {items.map((item, index) => (
          <li
            key={item.path}
            className="grid grid-cols-[44px_minmax(0,1fr)] border-t border-line phone:grid-cols-[34px_minmax(0,1fr)]"
          >
            <span className="pt-7 font-mono text-[16px] leading-[34px] font-medium text-red phone:pt-[22px] phone:leading-[28px]">
              {index + 1}
              <span className="sr-only">위</span>
            </span>
            <PostRow
              href={postHref(item.path)}
              title={item.title}
              description={item.description}
              art={<PostArt path={item.path} title={item.title} thumbnailUrl={item.thumbnailUrl} />}
              meta={
                <PostMeta
                  category={item.path}
                  date={item.createdAt}
                  updated={item.updatedAt}
                  isNew={item.isNew}
                  views={item.visitCount}
                />
              }
              className="border-t-0"
            />
          </li>
        ))}
      </ol>

      <div ref={sentinelRef} aria-hidden="true" />

      <div aria-live="polite" className="noscript:hidden flex flex-col items-center gap-4 border-t border-line pt-8">
        {status === "loading" && (
          <div className="w-full">
            <span className="sr-only">글을 더 불러오는 중입니다.</span>
            <PostRowSkeleton />
            <PostRowSkeleton />
            <PostRowSkeleton />
          </div>
        )}

        {status === "error" && (
          <>
            <p>글을 더 불러오지 못했습니다.</p>
            <Button variant="outline" onClick={loadMore}>
              재시도
            </Button>
          </>
        )}

        {status === "idle" && (
          <Button variant="outline" onClick={loadMore}>
            더 보기
          </Button>
        )}

        {status === "done" && (
          <>
            <p role="status" className="text-[15px] text-mut">
              더 이상 글이 없습니다.
            </p>
            <BackToTopButton variant="inline" />
          </>
        )}
      </div>
    </div>
  );
}
