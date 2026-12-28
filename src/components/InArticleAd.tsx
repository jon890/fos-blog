"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    /** 광고 스크립트를 받기 전에는 요청을 쌓는 배열이고, 받은 뒤에는 스크립트가 다른 객체로 바꾼다. */
    adsbygoogle?: { push: (request: object) => unknown };
  }
}

/** 애드센스의 "글 중간" 광고 단위 번호. 화면에 그대로 나가는 공개 값이다. */
const AD_SLOT = "3995801194";

/** 이미 광고를 요청한 자리. 같은 자리에 다시 요청하면 광고 스크립트가 오류를 낸다. */
const requestedSlots = new WeakSet<HTMLElement>();

/**
 * 글 중간의 광고 자리. 광고가 채워졌을 때만 표시와 여백이 보인다(markdown.css 의 .in-article-ad).
 * 글마다 새 자리가 필요하므로 쓰는 쪽에서 글마다 다른 key 를 준다.
 */
export function InArticleAd({ clientId }: { clientId: string }) {
  const slotRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || requestedSlots.has(slot)) return;

    const queue = (window.adsbygoogle ??= new Array<object>());
    const request = {};
    requestedSlots.add(slot);
    try {
      queue.push(request);
    } catch (error) {
      // 광고 때문에 글 화면이 오류 화면으로 바뀌지 않게 한다.
      console.error("광고 요청 실패", error);
    }

    return () => {
      // 스크립트를 받기 전에 글을 떠나면 쌓아 둔 요청을 거둔다. 남겨 두면 자리보다 요청이 많아져 오류가 난다.
      if (window.adsbygoogle !== queue || !Array.isArray(queue)) return;
      const index = queue.indexOf(request);
      if (index === -1) return;
      queue.splice(index, 1);
      requestedSlots.delete(slot);
    };
  }, []);

  return (
    <div className="in-article-ad">
      <p className="in-article-ad-label">광고</p>
      <ins
        ref={slotRef}
        className="adsbygoogle"
        style={{ display: "block", textAlign: "center" }}
        data-ad-layout="in-article"
        data-ad-format="fluid"
        data-ad-client={clientId}
        data-ad-slot={AD_SLOT}
      />
    </div>
  );
}
