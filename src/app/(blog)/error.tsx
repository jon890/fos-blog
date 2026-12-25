"use client";

import { ErrorScreen, type ErrorScreenProps } from "@/app/error-screen";

/** 공개 화면 하나가 그려지지 못한 오류. 머리와 꼬리는 공개 레이아웃의 것이 남는다. */
export default function BlogError({ retry }: ErrorScreenProps) {
  return <ErrorScreen retry={retry} />;
}
