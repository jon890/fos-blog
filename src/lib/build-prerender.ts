import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * `next build` 가 화면을 미리 그리는 중인지 알려 준다.
 *
 * 이미지는 DB 없이 빌드한다. 이때는 DB 를 조회하지 않고 빈 결과를 돌려준다.
 * 빌드가 만든 결과는 `scripts/drop-build-prerender.ts` 가 지우므로 방문자에게 나가지 않는다.
 * 서버가 도는 중에는 항상 false 라서, 조회 실패가 그대로 던져지고 앞서 만든 화면이 계속 나간다.
 */
export function isBuildPrerender(): boolean {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}
