/** 상자 한 개의 색. 빛이 왼쪽 위에서 들어와 윗면이 가장 밝고 오른쪽 면이 가장 어둡다. */
export interface Material {
  top: string;
  front: string;
  side: string;
}

export const MATERIALS = {
  ivory: { top: "#fbf8ee", front: "#e3decf", side: "#b9b29f" },
  steel: { top: "#8694a8", front: "#5d6b80", side: "#414d60" },
  ink: { top: "#39434f", front: "#262e38", side: "#191f27" },
  red: { top: "#f26b53", front: "#da4632", side: "#a22e1f" },
  amber: { top: "#ffd664", front: "#f5b52d", side: "#c08312" },
} as const satisfies Record<string, Material>;

export type MaterialName = keyof typeof MATERIALS;

export const AMBER_LAMP = "#ffd664";
export const BLUE_LAMP = "#4f86ff";
export const RED_LAMP = "#e8553f";
export const TRACE_COLOR = "#ffc93c";
export const PANEL_COLOR = "#1a212b";

/** 글 그림에서 서랍마다 켜지는 불빛 색. 주제를 뜻하지 않는 꾸밈이다. */
export const LAMP_COLORS = [
  "#4f86ff",
  "#e8553f",
  "#1fa08f",
  "#ef8a34",
  "#6f8ba6",
  "#a866b8",
  "#e0a62b",
  "#a3b23c",
  "#3fa3cf",
  "#39434f",
] as const;

export const white = (opacity: number) => `rgba(255,255,255,${opacity})`;
export const black = (opacity: number) => `rgba(0,0,0,${opacity})`;
