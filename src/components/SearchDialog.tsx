"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search, X, FileText, Loader2 } from "lucide-react";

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
            `/posts/${path.split("/").map(encodeURIComponent).join("/")}`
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
    router.push(`/posts/${path.split("/").map(encodeURIComponent).join("/")}`);
  };

  if (!isOpen) return null;

  const hasQuery = !!query.trim();
  const isPending = hasQuery && searchedQuery !== query;
  const showSkeleton = isPending && results.length === 0 && !searchError;

  // 머리글의 backdrop-filter 안에서는 fixed 가 머리글을 기준으로 잡히므로 body 바로 아래에 그린다.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[10vh]">
      {/* Backdrop — bg-black/50 고정. --color-bg-overlay 는 elevated surface 토큰이라 라이트 모드에서 불투명 연회색이 되어 scrim 으로 부적합 */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Dialog */}
      <div
        ref={dialogRef}
        className="relative w-full max-w-2xl mx-4 bg-[var(--color-bg-elevated)] rounded-[12px] shadow-[var(--shadow-modal)] border border-[var(--color-border-subtle)] overflow-hidden"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 p-4 border-b border-[var(--color-border-subtle)]">
          <Search className="w-5 h-5 text-[var(--color-fg-faint)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(-1);
            }}
            placeholder="게시글 검색..."
            className="flex-1 bg-transparent text-lg outline-none placeholder:text-[var(--color-fg-faint)] text-[var(--color-fg-primary)]"
          />
          {isLoading && (
            <Loader2 className="w-5 h-5 text-[var(--color-fg-faint)] animate-spin" />
          )}
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--color-bg-subtle)] transition-colors"
          >
            <X className="w-5 h-5 text-[var(--color-fg-faint)]" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto">
          {/* Skeleton */}
          {showSkeleton && (
            <ul className="py-2">
              {[0, 1, 2].map((i) => (
                <li key={i} className="px-4 py-3">
                  <div className="bg-[var(--color-bg-subtle)] animate-pulse h-12 rounded" />
                </li>
              ))}
            </ul>
          )}

          {/* 검색 에러 */}
          {searchError && !isLoading && (
            <div className="p-8 text-center text-[var(--color-fg-muted)]">
              {searchError}
            </div>
          )}

          {/* 빈 결과 */}
          {!searchError && hasQuery && results.length === 0 && !isPending && (
            <div className="p-8 text-center text-[var(--color-fg-muted)]">
              검색 결과가 없습니다.
            </div>
          )}

          {/* 결과 목록 */}
          {results.length > 0 && (
            <ul className="py-2">
              {results.map((result, idx) => (
                <li key={result.path}>
                  <button
                    ref={(el) => {
                      resultRefs.current[idx] = el;
                    }}
                    onClick={() => handleResultClick(result.path)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onFocus={() => setSelectedIndex(idx)}
                    data-selected={idx === selectedIndex}
                    className={`w-full px-4 py-3 flex items-start gap-3 transition-colors text-left ${
                      idx === selectedIndex
                        ? "bg-[var(--color-bg-subtle)]"
                        : "hover:bg-[var(--color-bg-subtle)]"
                    }`}
                  >
                    <FileText className="w-5 h-5 text-[var(--color-fg-faint)] mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[var(--color-fg-primary)] truncate">
                        {result.title}
                      </div>
                      <div className="text-sm text-[var(--color-fg-muted)] flex items-center gap-2">
                        {(result.categories?.length ? result.categories : [result.category]).map((cat) => (
                          <span key={cat} className="px-1.5 py-0.5 bg-[var(--color-bg-subtle)] text-[var(--color-fg-secondary)] rounded text-xs">
                            {cat}
                          </span>
                        ))}
                        {result.description && (
                          <span className="truncate">{result.description}</span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* 빈 쿼리 안내 */}
          {!hasQuery && (
            <div className="p-8 text-center text-[var(--color-fg-muted)]">
              <p className="text-sm">제목, 내용, 설명에서 검색합니다.</p>
              <p className="text-xs mt-2">
                <kbd className="px-2 py-1 bg-[var(--color-bg-subtle)] text-[var(--color-fg-secondary)] border border-[var(--color-border-subtle)] rounded text-xs">
                  ESC
                </kbd>{" "}
                로 닫기
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
