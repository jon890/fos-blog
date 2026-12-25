import { Suspense } from "react";
import { notFound } from "next/navigation";

import NotFound from "./not-found";

function RespondNotFound(): never {
  notFound();
}

/**
 * 글이나 폴더가 없을 때 화면이 돌려주는 내용. 404 로 응답하고 없는 주소의 화면을 보인다.
 *
 * 화면이 notFound() 를 바로 부르면 Next 가 빈 문서를 보내고 브라우저에서 안내를 그린다.
 * 그러면 자바스크립트를 끈 방문자에게는 아무것도 보이지 않으므로 같은 안내를 HTML 에도 담는다.
 */
export function MissingPage() {
  return (
    <Suspense fallback={<NotFound />}>
      <RespondNotFound />
    </Suspense>
  );
}
