/** 화면 좌표. 단위는 CSS 픽셀이다. */
export type Point = readonly [x: number, y: number];

export interface ShapeStyle {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
}

/**
 * 그림 도구가 쓰는 그리기 동작 전부.
 * 브라우저의 캔버스와 공유 이미지의 SVG 가 같은 그림을 내도록 다각형과 꺾은선만 둔다.
 * 원은 부르는 쪽에서 다각형으로 바꾼다.
 */
export interface Painter {
  polygon(points: readonly Point[], style: ShapeStyle): void;
  polyline(points: readonly Point[], color: string, lineWidth: number): void;
  /** 다음에 그리는 모양의 불투명도. 1 이 기본값이다. */
  setOpacity(opacity: number): void;
}

export interface Size {
  width: number;
  height: number;
}

/** 여러 번 다시 그리는 그리기 판 */
export interface Surface {
  painter: Painter;
  /** 크기를 바꾸면 그려 둔 것이 지워진다. */
  resize(size: Size): void;
  clear(): void;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
