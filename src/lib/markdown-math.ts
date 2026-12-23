import type { Options } from "remark-math";

// 본문의 `$0.10` 같은 금액 두 개가 수식 구분자로 읽히지 않게 `$` 하나는 글자로 둔다.
// 화면 변환과 용어 감지가 같은 범위를 수식으로 봐야 해서 함께 쓴다.
export const REMARK_MATH_OPTIONS: Options = { singleDollarTextMath: false };
