import { permanentRedirect } from "next/navigation";

/** 옛 기본 공유 이미지의 주소. 메신저와 검색 결과에 남아 있어 새 공유 이미지로 보낸다. */
export function GET() {
  permanentRedirect("/opengraph-image");
}
