"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";

interface FooterLinkProps extends Omit<ComponentProps<typeof Link>, "href" | "onClick"> {
  href: string;
}

/**
 * 꼬리의 안쪽 링크. 지금 보는 화면을 가리키면 맨 위로 올린다.
 * Next 는 같은 주소로 가는 링크를 눌러도 화면을 움직이지 않아, 아무 일도 없는 것처럼 보인다.
 */
export function FooterLink({ href, ...props }: FooterLinkProps) {
  const pathname = usePathname();

  const handleClick = (event: MouseEvent) => {
    const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (pathname === href && !opensElsewhere) window.scrollTo({ top: 0 });
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}
