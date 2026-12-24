import type { Options as PrettyCodeOptions } from "rehype-pretty-code";
import githubDark from "shiki/themes/github-dark.mjs";
import { removeTabMeta } from "./rehype-code-tabs";

/** 코드 바탕(code 토큰) 위에서 읽히도록 바꾼 색. 주석의 원래 색은 명암비가 4.5:1 에 못 미친다. */
const CODE_COLORS = {
  "#6a737d": "#8fa0b2", // 주석
  "#9ecbff": "#f7c65b", // 문자열
  "#f97583": "#ff9d88", // 예약어
  "#79b8ff": "#9dbcff", // 숫자, 상수
};

export const PRETTY_CODE_OPTIONS: PrettyCodeOptions = {
  theme: {
    light: "github-light",
    dark: { ...githubDark, colorReplacements: CODE_COLORS },
  },
  defaultLang: "plaintext",
  keepBackground: false, // 바탕은 markdown.css 의 .code-card 가 정한다
  bypassInlineCode: true, // 글줄 안의 코드는 markdown.css 가 꾸민다
  filterMetaString: removeTabMeta,
};
