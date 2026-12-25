import type { IsometricPen, SceneBox } from "../drawing/isometric";
import type { HeroLabel, HeroProgress, HeroTarget } from "./types";

export type ReportProgress = (progress: HeroProgress) => void;

/**
 * 첫 화면 그림 하나. 멈춰 있는 것은 아래 판에 한 번만 그리고, 움직이는 것만 위 판에 다시 그린다.
 * 장면은 시계나 화면을 모른다. 흐른 시간은 advance() 로만 받는다.
 */
export interface HeroScene {
  readonly box: SceneBox;
  /** 그림 틀에 맞춘 크기에 더 곱하는 값 */
  readonly zoom: number;
  /** 고른 장면이 화면에 나타날 때 처음부터 다시 시작한다. */
  restart(): void;
  /** rise 는 0 에서 1 로 커지며 상자가 바닥에서 올라온다. */
  drawStill(pen: IsometricPen, rise: number): void;
  /** 흐른 시간만큼 진행한다. 위 판을 다시 그려야 하면 true 를 돌려준다. */
  advance(seconds: number): boolean;
  /** 움직임을 줄였을 때 보일 마지막 모습으로 바로 넘어간다. */
  finish(): void;
  drawMoving(pen: IsometricPen): void;
  /** 그림이 움직이며 닿을 수 있는 가장 먼 자리. 글과 겹치는지 볼 때 함께 잰다. */
  drawReach?(pen: IsometricPen): void;
  pointAt?(pen: IsometricPen, x: number, y: number): HeroTarget | null;
  clearPointer?(): void;
  label?(pen: IsometricPen): HeroLabel | null;
}
