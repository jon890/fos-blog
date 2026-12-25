import type { ReactNode } from "react";

import { SectionTitle } from "@/components/ui/section-title";

interface ListHeadingProps {
  title: string;
  description?: string;
  /** 제목 위에 놓는 상위 폴더 링크 */
  parents?: ReactNode;
}

/** 목록 화면의 제목과 그 아래 한 줄 설명 */
export function ListHeading({ title, description, parents }: ListHeadingProps) {
  return (
    <>
      {parents}
      <SectionTitle size="page">{title}</SectionTitle>
      {description && <p className="mt-2.5 text-[18px] text-mut">{description}</p>}
    </>
  );
}
