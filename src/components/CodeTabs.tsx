"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { setPreferredCodeTab, usePreferredCodeTab } from "./markdown/code-tab-preference";

interface CodeTabsProps {
  tabs: { name: string; panel: ReactNode }[];
}

/** 자바스크립트를 끄면 탭을 누를 수 없으므로 모든 코드를 이름과 함께 차례로 보인다. */
const SHOW_ALL_CSS =
  ".code-tabs-list{display:none!important}.code-tabs-panel{display:block!important}.code-tabs-name{display:block!important}";

/** 같은 내용을 여러 언어로 쓴 코드 묶음. 고른 언어가 없는 묶음은 첫 언어를 보인다. */
export function CodeTabs({ tabs }: CodeTabsProps) {
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const preferred = usePreferredCodeTab();
  const active = Math.max(
    0,
    tabs.findIndex(({ name }) => name === preferred),
  );

  const select = (index: number) => {
    const list = listRef.current;
    const before = list?.getBoundingClientRect().top ?? 0;
    flushSync(() => setPreferredCodeTab(tabs[index].name));
    // 위에 있는 묶음도 함께 바뀌어 높이가 달라진다. 누른 탭이 화면에서 움직이지 않게 한다.
    const moved = (list?.getBoundingClientRect().top ?? 0) - before;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const next = {
      ArrowRight: (active + 1) % tabs.length,
      ArrowLeft: (active - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div className="code-tabs">
      <noscript>
        <style>{SHOW_ALL_CSS}</style>
      </noscript>
      <div ref={listRef} role="tablist" aria-label="코드 언어" className="code-tabs-list" onKeyDown={handleKeyDown}>
        {tabs.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => select(index)}
          >
            {name}
          </button>
        ))}
      </div>
      {tabs.map(({ name, panel }, index) => (
        <div
          key={name}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          className="code-tabs-panel"
          style={index === active ? undefined : { display: "none" }}
        >
          <p className="code-tabs-name" style={{ display: "none" }}>
            {name}
          </p>
          {panel}
        </div>
      ))}
    </div>
  );
}
