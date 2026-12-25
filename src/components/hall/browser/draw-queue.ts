const pending = new Set<() => void>();
let frame: number | null = null;

function drawNext() {
  frame = null;
  const [draw] = pending;
  if (!draw) return;
  pending.delete(draw);
  if (pending.size > 0) frame = requestAnimationFrame(drawNext);
  draw();
}

/**
 * 글 그림을 한 프레임에 한 장씩 그린다. 목록을 빠르게 내려도 한꺼번에 그리느라 멈칫하지 않게 한다.
 * 돌려주는 함수를 부르면 아직 그리지 않은 것을 취소한다.
 */
export function enqueueDraw(draw: () => void): () => void {
  pending.add(draw);
  frame ??= requestAnimationFrame(drawNext);
  return () => {
    pending.delete(draw);
    if (pending.size === 0 && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
}
