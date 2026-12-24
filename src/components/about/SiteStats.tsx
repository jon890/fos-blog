import type { ReactNode } from "react";

import { formatDate } from "@/lib/date-utils";

interface SiteStatsProps {
  postCount: number;
  categoryCount: number;
  /** 활성 글 가운데 가장 늦은 수정 시각. 글이 없으면 null */
  lastSyncAt: Date | null;
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[16px] text-mut">{label}</dt>
      <dd className="mt-1 font-serif text-[30px] leading-[1.35] font-bold tracking-[-0.022em] phone:text-[26px]">
        {children}
      </dd>
    </div>
  );
}

export function SiteStats({ postCount, categoryCount, lastSyncAt }: SiteStatsProps) {
  if (postCount === 0) return <p className="text-mut">아직 올라온 글이 없습니다.</p>;

  const lastEditedOn = formatDate(lastSyncAt).replaceAll(".", "-");

  return (
    <dl className="flex flex-wrap gap-x-16 gap-y-6">
      <Stat label="지금까지 쓴 글">{postCount.toLocaleString("ko")}편</Stat>
      <Stat label="글을 나눈 폴더">{categoryCount.toLocaleString("ko")}개</Stat>
      {lastEditedOn && (
        <Stat label="마지막으로 글을 고친 날">
          <time dateTime={lastEditedOn}>{lastEditedOn}</time>
        </Stat>
      )}
    </dl>
  );
}
