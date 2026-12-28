import { useEffect, useState } from "react";

const VIEW_PARAM = "view";

/** guide 는 주제별로 묶은 소개 글, date 는 달별 목록이다. */
export type ArchiveView = "guide" | "date";

/** 글을 읽고 돌아와도 보던 목록이 나오게 고른 보기를 주소에 남긴다. */
export function useArchiveView(): [ArchiveView, (view: ArchiveView) => void] {
  const [view, setView] = useState<ArchiveView>("guide");

  // 화면은 미리 만들어 두므로 주소의 보기는 화면이 뜬 뒤에 읽는다.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get(VIEW_PARAM) === "date") setView("date");
  }, []);

  return [
    view,
    (next) => {
      setView(next);
      const url = new URL(window.location.href);
      if (next === "date") url.searchParams.set(VIEW_PARAM, next);
      else url.searchParams.delete(VIEW_PARAM);
      window.history.replaceState(null, "", url);
    },
  ];
}

interface ViewSwitchProps {
  view: ArchiveView;
  onChange: (view: ArchiveView) => void;
  /** 달별 목록의 글 수 */
  count: number;
}

export function ViewSwitch({ view, onChange, count }: ViewSwitchProps) {
  const views = [
    { key: "guide", name: "주제별로 보기" },
    { key: "date", name: `날짜순으로 모두 보기 ${count}편` },
  ] as const;

  return (
    <div
      role="group"
      aria-label="글 목록 보기"
      className="noscript:hidden mb-9 flex flex-wrap gap-x-7 border-b border-line"
    >
      {views.map(({ key, name }) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          onClick={() => onChange(key)}
          className="-mb-px cursor-pointer border-b-2 border-transparent py-2.5 text-[17px] text-mut hover:text-ink aria-pressed:border-ink aria-pressed:font-semibold aria-pressed:text-ink"
        >
          {name}
        </button>
      ))}
    </div>
  );
}
