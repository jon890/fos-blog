/** 글자열을 32비트 씨앗 값으로 바꾼다(FNV-1a). 같은 경로는 언제나 같은 씨앗이다. */
export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  return hash >>> 0;
}

export type Random = () => number;

/** 씨앗이 같으면 같은 순서로 0 이상 1 미만의 값을 내는 함수를 만든다(mulberry32). */
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 이상 count 미만의 정수 */
export const pickIndex = (random: Random, count: number) => Math.floor(random() * count);
