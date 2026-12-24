import { useEffect, useState } from "react";

const SEARCH_DEBOUNCE_MS = 300;
const QUERY_PARAM = "q";

interface SearchResult {
  query: string;
  words: readonly string[];
  paths: ReadonlySet<string>;
}

interface ArchiveSearch {
  query: string;
  setQuery: (query: string) => void;
  status: "idle" | "searching" | "done" | "error";
  /** 마지막으로 마친 검색. 다음 낱말을 찾는 동안에도 남아 있다 */
  result: SearchResult | null;
  retry: () => void;
}

/** 글을 읽고 돌아왔을 때 찾던 목록이 다시 나오게 검색어를 주소에 남긴다. */
function writeQueryToAddress(query: string) {
  const url = new URL(window.location.href);
  if ((url.searchParams.get(QUERY_PARAM) ?? "") === query) return;
  if (query) url.searchParams.set(QUERY_PARAM, query);
  else url.searchParams.delete(QUERY_PARAM);
  window.history.replaceState(null, "", url);
}

export function withQuery(href: string, query: string): string {
  return query ? `${href}?${new URLSearchParams({ [QUERY_PARAM]: query })}` : href;
}

/** 입력이 멈추면 낱말에 맞는 글의 경로를 찾는다. 이어서 친 낱말보다 늦게 온 응답은 버린다. */
export function useArchiveSearch(): ArchiveSearch {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const trimmed = query.trim();

  // 화면은 검색어 없이 미리 만들어 두므로 주소의 검색어는 화면이 뜬 뒤에 읽는다.
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get(QUERY_PARAM);
    if (initial) setQuery(initial);
  }, []);

  useEffect(() => {
    setFailed(false);
    if (!trimmed) {
      setResult(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      writeQueryToAddress(trimmed);
      try {
        const response = await fetch(`/api/search/paths?${new URLSearchParams({ q: trimmed })}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: { paths: string[] } = await response.json();
        if (controller.signal.aborted) return;
        setResult({ query: trimmed, words: trimmed.split(/\s+/), paths: new Set(data.paths) });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("글을 찾지 못했습니다", error);
        setFailed(true);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, attempt]);

  const status = !trimmed ? "idle" : failed ? "error" : result?.query === trimmed ? "done" : "searching";

  return {
    query,
    setQuery(next) {
      setQuery(next);
      if (!next.trim()) writeQueryToAddress("");
    },
    status,
    result: trimmed ? result : null,
    retry: () => setAttempt((count) => count + 1),
  };
}
