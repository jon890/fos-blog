"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search, X, Loader2 } from "lucide-react";

import { getTopic } from "@/lib/category-meta";
import { postHref } from "@/lib/path-utils";

const SEARCH_DEBOUNCE_MS = 300;

interface SearchResult {
  title: string;
  path: string;
  category: string;
  categories?: string[];
  description?: string | null;
}

interface SearchDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 글이 속한 주제의 이름. 서로 다른 폴더가 같은 주제면 한 번만 보인다. */
function topicNames({ category, categories }: SearchResult): string[] {
  const folders = categories?.length ? categories : [category];
  return [...new Set(folders.map((folder) => getTopic(folder).name))];
}

export function SearchDialog({ isOpen, onClose }: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  /** results 가 어떤 검색어의 결과인지. 마친 검색이 없으면 null */
  const [searchedQuery, setSearchedQuery] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndexRef = useRef(-1);
  const router = useRouter();

  useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  useEffect(() => {
    resultRefs.current = resultRefs.current.slice(0, results.length);
  }, [results]);

  const performSearch = useCallback(async (searchQuery: string, signal: AbortSignal) => {
    if (!searchQuery.trim()) {
      setResults([]);
      setSelectedIndex(-1);
      setSearchError(null);
      setSearchedQuery(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setSearchError(null);
    try {
      const response = await fetch(
        `/api/search?q=${encodeURIComponent(searchQuery)}&limit=10`,
        { signal }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (signal.aborted) return;
      const newResults = data.results || [];
      setResults(newResults);
      setSearchedQuery(searchQuery);
      setSelectedIndex(newResults.length > 0 ? 0 : -1);
    } catch (error) {
      if (signal.aborted) return;
      console.error("Search failed:", error);
      setResults([]);
      setSearchedQuery(null);
      setSelectedIndex(-1);
      setSearchError("검색 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      // 취소된 요청 뒤에는 다음 검색이 이어지므로 로딩 표시를 건드리지 않는다.
      if (!signal.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      performSearch(query, controller.signal);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, performSearch]);

  // 이전 포커스 보존. 닫으면 검색 창을 연 요소로 되돌린다.
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    // 앞서 찾던 낱말을 골라 두어, 바로 치면 새 낱말로 바뀌게 한다.
    inputRef.current?.select();

    return () => previousFocus?.focus();
  }, [isOpen]);

  // ESC 닫기 + Tab 을 검색 창 안에 묶기
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "Tab") {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>("input, button");
        if (!focusables?.length) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        const isOutside = !dialogRef.current?.contains(active);

        if (e.shiftKey && (active === first || isOutside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || isOutside)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  // 키보드 네비게이션 (ArrowDown/Up/Enter)
  // selectedIndex 는 ref 로 참조해 dep array 에서 제외 — 키보드 이동 시마다 listener 재등록 회피
  useEffect(() => {
    const handleNavKeyDown = (e: KeyboardEvent) => {
      // 한글 조합을 끝내는 keydown 뒤에 같은 키의 keydown 이 한 번 더 온다.
      if (!isOpen || results.length === 0 || e.isComposing) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % results.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev <= 0 ? results.length : prev) - 1);
      } else if (e.key === "Enter") {
        // 닫기 버튼처럼 결과가 아닌 버튼과 링크의 Enter 는 그 요소에 맡긴다.
        const control = e.target instanceof Element ? e.target.closest("button, a") : null;
        if (control && !resultRefs.current.some((result) => result === control)) return;

        const idx = selectedIndexRef.current;
        if (idx >= 0 && idx < results.length) {
          e.preventDefault();
          const path = results[idx].path;
          onClose();
          setQuery("");
          setResults([]);
          setSearchedQuery(null);
          setSelectedIndex(-1);
          router.push(
            postHref(path)
          );
        }
      }
    };

    document.addEventListener("keydown", handleNavKeyDown);
    return () => document.removeEventListener("keydown", handleNavKeyDown);
  }, [isOpen, results, onClose, router]);

  // 선택 항목이 바뀌면 스크롤로 보이게
  useEffect(() => {
    if (selectedIndex >= 0 && resultRefs.current[selectedIndex]) {
      resultRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  const handleResultClick = (path: string) => {
    onClose();
    setQuery("");
    setResults([]);
    setSearchedQuery(null);
    setSelectedIndex(-1);
    router.push(postHref(path));
  };

  if (!isOpen) return null;

  const hasQuery = !!query.trim();
  const isPending = hasQuery && searchedQuery !== query;
  const showSkeleton = isPending && results.length === 0 && !searchError;

  // 머리글이 색 바탕 위에 겹칠 때도 화면 전체를 덮도록 body 바로 아래에 그린다.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center px-[var(--pad)] pt-[10vh]">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="글 찾기"
        className="relative flex max-h-[80vh] w-full max-w-[720px] flex-col border border-line bg-bg text-ink"
      >
        <div className="mx-6 flex h-[68px] shrink-0 items-center gap-3 border-b-2 border-ink focus-within:border-link phone:mx-4 phone:h-[60px]">
          <Search aria-hidden className="size-[19px] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(-1);
            }}
            aria-label="찾을 낱말"
            placeholder="게시글 검색..."
            className="h-full min-w-0 flex-1 bg-transparent text-[19px] outline-none placeholder:text-mut"
          />
          {isLoading && <Loader2 aria-hidden className="size-5 shrink-0 animate-spin text-mut" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="-mr-2.5 flex size-11 shrink-0 items-center justify-center text-mut hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {showSkeleton && (
            <ul className="px-6 py-2 phone:px-4">
              {[0, 1, 2].map((i) => (
                <li key={i} className="space-y-2.5 border-b border-line py-4 last:border-b-0">
                  <div className="h-5 w-2/3 bg-soft" />
                  <div className="h-4 w-full bg-soft" />
                </li>
              ))}
            </ul>
          )}

          {searchError && !isLoading && <p className="px-6 py-10 phone:px-4">{searchError}</p>}

          {!searchError && hasQuery && results.length === 0 && !isPending && (
            <p className="px-6 py-10 text-mut phone:px-4">검색 결과가 없습니다.</p>
          )}

          {results.length > 0 && (
            <ul className="py-2">
              {results.map((result, idx) => (
                <li key={result.path} className="mx-6 border-b border-line last:border-b-0 phone:mx-4">
                  <button
                    type="button"
                    ref={(el) => {
                      resultRefs.current[idx] = el;
                    }}
                    onClick={() => handleResultClick(result.path)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onFocus={() => setSelectedIndex(idx)}
                    data-selected={idx === selectedIndex}
                    // 고른 줄은 옅은 면과 왼쪽 선으로 함께 표시한다. 면만으로는 바탕과 구분하기 어렵다.
                    className="-mx-6 block w-[calc(100%+48px)] border-l-4 border-transparent py-3.5 pr-6 pl-5 text-left -outline-offset-3 data-[selected=true]:border-amber data-[selected=true]:bg-soft phone:-mx-4 phone:w-[calc(100%+32px)] phone:pr-4 phone:pl-3"
                  >
                    <span className="block font-serif text-[18px] leading-[1.5] font-bold tracking-[-0.022em]">
                      {result.title}
                    </span>
                    <span className="mt-1 flex gap-3.5 text-[15px] leading-[1.6] text-mut">
                      <b className="shrink-0 font-semibold text-ink">{topicNames(result).join(", ")}</b>
                      {result.description && <span className="truncate">{result.description}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!hasQuery && (
            <p className="px-6 py-10 text-mut phone:px-4">
              제목, 내용, 요약에서 찾습니다. <kbd className="border border-line px-1.5 py-0.5 text-[14px]">ESC</kbd> 를
              누르면 닫힙니다.
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
