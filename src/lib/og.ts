export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/**
 * DB 조회가 실패했을 때의 공유 이미지 응답.
 * 메신저는 200으로 받은 이미지를 Cache-Control과 무관하게 자체 보관하므로 대체 이미지를 보내지 않는다.
 */
export function ogQueryFailedResponse(): Response {
  return new Response("Service Unavailable", {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}
