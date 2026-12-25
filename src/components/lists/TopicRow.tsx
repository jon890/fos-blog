import Link from "next/link";

import { TopicMark } from "@/components/ui/topic-mark";

interface TopicRowProps {
  name: string;
  color: string;
  href: string;
  count: number;
  description?: string;
}

/** 주제 목록의 한 줄: 색, 이름, 설명, 글 수 */
export function TopicRow({ name, color, href, count, description }: TopicRowProps) {
  return (
    <Link
      href={href}
      className="group grid grid-cols-[12px_200px_minmax(0,1fr)_64px] items-baseline gap-x-[18px] border-b border-line py-5 tablet:grid-cols-[12px_minmax(0,1fr)_64px] phone:gap-x-3 phone:py-4"
    >
      <TopicMark color={color} />
      <span className="font-serif text-[21px] leading-[1.46] font-bold tracking-[-0.022em] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
        {name}
      </span>
      <span className="text-[16px] text-mut tablet:order-last tablet:col-start-2 tablet:mt-1">{description}</span>
      <span className="text-right font-mono text-[15px] text-mut">{count}편</span>
    </Link>
  );
}
