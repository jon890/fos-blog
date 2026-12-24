import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";

export interface ErrorScreenProps {
  /** 서버에서 다시 받아 그린다. Next 가 넘긴다 */
  retry: () => void;
}

/** 조회 실패처럼 잠시 뒤 풀릴 수 있는 오류의 화면. 없는 주소의 화면(not-found.tsx)과 문구를 섞지 않는다. */
export function ErrorScreen({ retry }: ErrorScreenProps) {
  return (
    <Wrap className="pt-16 pb-[120px] in-[.site]:pb-0 phone:pt-10">
      <div role="alert">
        <SectionTitle size="page">지금은 화면을 불러오지 못했습니다</SectionTitle>
        <p className="mt-2.5 text-[18px] text-mut">
          페이지가 없어진 것은 아닙니다. 글을 읽어 오는 데 문제가 생겼으니 잠시 뒤 다시 시도해 주세요.
        </p>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <Button size="lg" onClick={() => retry()}>
          다시 시도
        </Button>
        {/* 오류가 난 상태를 버리고 새로 받도록 화면 전체를 다시 연다 */}
        <a href="/" className="font-semibold text-link underline underline-offset-[6px]">
          첫 화면으로 가기
        </a>
      </div>
    </Wrap>
  );
}
