import { useSyncExternalStore } from "react";

const STORAGE_KEY = "code-tab";

const listeners = new Set<() => void>();
/** undefined: 아직 저장소를 읽지 않음, null: 고른 적 없음 */
let preferred: string | null | undefined;

function readPreferred(): string | null {
  if (preferred === undefined) {
    try {
      preferred = localStorage.getItem(STORAGE_KEY);
    } catch {
      // 저장소를 막은 브라우저. 이 화면에 있는 동안만 기억한다.
      preferred = null;
    }
  }
  return preferred;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 고른 탭 이름을 기억하고 화면에 있는 모든 묶음에 알린다. */
export function setPreferredCodeTab(name: string) {
  preferred = name;
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // 위와 같다.
  }
  listeners.forEach((listener) => listener());
}

/** 마지막으로 고른 탭 이름. 서버가 그린 화면과 맞추려고 처음에는 null 이다. */
export function usePreferredCodeTab(): string | null {
  return useSyncExternalStore(subscribe, readPreferred, () => null);
}
