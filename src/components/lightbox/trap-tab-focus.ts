const FOCUSABLE = "a[href], button:not([disabled])";

/**
 * Tab 포커스를 모달 안에서 돌린다.
 * aria-modal 은 스크린리더 인지만 바꾸므로 실제 포커스는 직접 묶어야 한다.
 */
export function trapTabFocus(event: KeyboardEvent, container: HTMLElement | null) {
  if (event.key !== "Tab" || !container) return;
  const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE);
  if (focusables.length === 0) return;

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const leaving = active === (event.shiftKey ? first : last);
  // 모달의 빈 곳을 누르면 포커스가 body 로 가므로 밖에 있는 포커스도 다시 들여온다.
  if (!leaving && container.contains(active)) return;

  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}
