"use client";

import { SITE } from "@/lib/site";
import { Wrap } from "@/components/ui/wrap";
import { ErrorScreen, type ErrorScreenProps } from "./error-screen";

/** 공개 레이아웃이 그려지지 못한 오류. 머리가 없으므로 블로그 이름을 함께 보인다. */
export default function RootError({ retry }: ErrorScreenProps) {
  return (
    <>
      <div className="border-b border-line">
        <Wrap className="flex h-[84px] items-center phone:h-[66px]">
          <span className="font-serif text-[23px] font-bold tracking-[-0.022em]">{SITE.name}</span>
        </Wrap>
      </div>
      <main>
        <ErrorScreen retry={retry} />
      </main>
    </>
  );
}
