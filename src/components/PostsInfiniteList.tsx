"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PostData } from "@/infra/db/types";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { PostCard } from "./PostCard";
import { PostCardSkeleton } from "./PostCardSkeleton";
import { BackToTopButton } from "./BackToTopButton";

const PAGE_SIZE = DEFAULT_PAGE_SIZE;

export type PostItem = PostData & { visitCount: number };

type Props =
  | {
      mode: "latest";
      initialItems: PostItem[];
      initialNextCursor: string | null;
    }
  | {
      mode: "popular";
      initialItems: PostItem[];
      initialOffset: number;
      initialHasMore: boolean;
    };

export function PostsInfiniteList(props: Props) {
  const isLatest = props.mode === "latest";
  const [items, setItems] = useState<PostItem[]>(props.initialItems);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "done">(
    () => {
      if (props.mode === "latest") {
        return props.initialNextCursor === null ? "done" : "idle";
      }
      return props.initialHasMore ? "idle" : "done";
    }
  );
  const [nextCursor, setNextCursor] = useState<string | null>(
    props.mode === "latest" ? props.initialNextCursor : null
  );
  const [nextOffset, setNextOffset] = useState<number>(
    props.mode === "popular" ? props.initialOffset : 0
  );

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
      let url: string;
      if (props.mode === "latest") {
        url = `/api/posts/latest?limit=${PAGE_SIZE}${nextCursor ? `&cursor=${encodeURIComponent(nextCursor)}` : ""}`;
      } else {
        url = `/api/posts/popular?limit=${PAGE_SIZE}&offset=${nextOffset}`;
      }

      const res = await fetch(url);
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

      if (props.mode === "latest") {
        setNextCursor(data.nextCursor);
        setStatus(data.nextCursor === null ? "done" : "idle");
      } else {
        setNextOffset(data.nextOffset);
        setStatus(data.hasMore ? "idle" : "done");
      }
    } catch {
      setStatus("error");
    }
  }, [props.mode, nextCursor, nextOffset]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "200px" }
    );
    observerRef.current.observe(sentinel);

    return () => {
      observerRef.current?.disconnect();
    };
  }, [loadMore]);

  return (
    <div>
      <div
        role="feed"
        className={
          isLatest
            ? "grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
            : "space-y-3"
        }
      >
        {items.map((item, index) => (
          <PostCard
            key={item.path}
            post={item}
            variant={isLatest ? "grid" : "row"}
            viewCount={item.visitCount}
            preloadThumbnail={index === 0}
          />
        ))}
      </div>

      <div ref={sentinelRef} aria-hidden="true" />

      <div aria-live="polite" className="mt-6 flex flex-col items-center gap-4">
        {status === "loading" && (
          <div
            className={
              isLatest
                ? "grid w-full grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
                : "w-full space-y-3"
            }
          >
            <PostCardSkeleton variant={isLatest ? "grid" : "row"} />
            <PostCardSkeleton variant={isLatest ? "grid" : "row"} />
            <PostCardSkeleton variant={isLatest ? "grid" : "row"} />
          </div>
        )}

        {status === "error" && (
          <button
            onClick={loadMore}
            className="px-4 py-2 rounded-lg bg-[var(--color-bg-elevated)] text-[var(--color-error)] hover:bg-[color-mix(in_oklch,var(--color-fg-primary)_5%,transparent)] border border-[var(--color-border-subtle)] hover:border-[var(--color-border-default)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-400)] font-mono text-[12px] uppercase tracking-[0.06em]"
          >
            재시도
          </button>
        )}

        {status === "idle" && (
          <button
            onClick={loadMore}
            className="px-4 py-2 rounded-lg bg-[var(--color-bg-elevated)] text-[var(--color-fg-secondary)] hover:bg-[color-mix(in_oklch,var(--color-fg-primary)_5%,transparent)] hover:text-[var(--color-fg-primary)] border border-[var(--color-border-subtle)] hover:border-[var(--color-border-default)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-400)] font-mono text-[12px] uppercase tracking-[0.06em]"
          >
            더 보기
          </button>
        )}

        {status === "done" && (
          <>
            <p role="status" className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--color-fg-muted)]">
              더 이상 글이 없습니다.
            </p>
            <BackToTopButton variant="inline" />
          </>
        )}
      </div>
    </div>
  );
}
