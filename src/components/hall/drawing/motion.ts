export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/** 빠르게 시작해 천천히 멈추는 움직임 */
export const easeOut = (progress: number) => 1 - (1 - progress) ** 3;
