import type { Painter, Point, Rect, ShapeStyle, Surface } from "./drawing/painter";
import type { HeroPost, HeroTopic } from "./hero/types";

export type DrawCommand =
  | { type: "polygon"; points: readonly Point[]; style: ShapeStyle }
  | { type: "polyline"; points: readonly Point[]; color: string; lineWidth: number }
  | { type: "opacity"; opacity: number };

/** 그리기 명령을 순서대로 모으는 가짜 그리기 판 */
export function createRecorder() {
  const commands: DrawCommand[] = [];
  const painter: Painter = {
    polygon: (points, style) => void commands.push({ type: "polygon", points, style }),
    polyline: (points, color, lineWidth) => void commands.push({ type: "polyline", points, color, lineWidth }),
    setOpacity: (opacity) => void commands.push({ type: "opacity", opacity }),
  };
  const surface: Surface = { painter, resize: () => {}, clear: () => void (commands.length = 0) };
  return { commands, painter, surface };
}

export const pointsOf = (commands: readonly DrawCommand[]) =>
  commands.flatMap((command) => (command.type === "opacity" ? [] : [...command.points]));

/** 채운 도형 가운데 글 자리에 꼭짓점이나 변이 걸치는 것이 있는지 본다. */
export function coversRect(commands: readonly DrawCommand[], rect: Rect) {
  return commands.some((command) => {
    if (command.type === "opacity") return false;
    return command.points.some(([x, y], index) => {
      const [nextX, nextY] = command.points[(index + 1) % command.points.length];
      return Array.from({ length: 21 }, (_, step) => step / 20).some((ratio) => {
        const atX = x + (nextX - x) * ratio;
        const atY = y + (nextY - y) * ratio;
        return atX > rect.left && atX < rect.right && atY > rect.top && atY < rect.bottom;
      });
    });
  });
}

export const TOPICS: HeroTopic[] = [
  { key: "database", label: "데이터베이스", lamp: "#4f86ff", href: "/category/database" },
  { key: "java", label: "Java", lamp: "#ef8a34", href: "/category/java" },
  { key: "etc", label: "그 밖의 글", lamp: "#a58d74" },
];

/** 2024년 1월부터 사흘에 한 편씩 쓴 글 */
export function createPosts(count: number): HeroPost[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `글 ${index}`,
    href: `/posts/${index}`,
    topic: TOPICS[index % TOPICS.length].key,
    date: new Date(Date.UTC(2024, 0, 1 + index * 3)).toISOString().slice(0, 10),
  }));
}
