import { SITE } from "@/lib/site";
import { fullCover, OG_TOKENS, renderShareImage } from "./share-image";

/** 사이트를 소개하는 그림. 홈과, 글을 찾지 못한 공유 이미지가 함께 쓴다. */
export function renderSiteImage(): Promise<Response> {
  return renderShareImage({
    title: SITE.title,
    description: SITE.description,
    background: OG_TOKENS.field,
    brand: false,
    draw: fullCover({ title: "", path: "/", background: OG_TOKENS.field, topicScene: "tree" }),
  });
}
