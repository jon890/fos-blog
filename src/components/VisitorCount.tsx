"use client";

import { useState, useEffect } from "react";

interface VisitorData {
  totalCount: number;
  todayCount: number;
}

export function VisitorCount() {
  const [data, setData] = useState<VisitorData | null>(null);

  useEffect(() => {
    const fetchVisitorCount = async () => {
      try {
        const res = await fetch("/api/visit?total=true");
        if (res.ok) {
          const json = await res.json();
          setData({
            // 합계는 MySQL 의 DECIMAL 이라 문자열로 온다.
            totalCount: Number(json.totalCount),
            todayCount: Number(json.todayCount),
          });
        }
      } catch {
        // 실패해도 UI에 영향 없음
      }
    };

    fetchVisitorCount();
  }, []);

  // 수를 받기 전에도 한 줄을 비워 두어 꼬리의 높이가 바뀌지 않게 한다.
  return (
    <p className="min-h-[1.6em] leading-[1.6]">
      {data && (
        <>
          오늘 <b className="font-normal">{data.todayCount.toLocaleString("ko")}</b>명, 지금까지{" "}
          <b className="font-normal">{data.totalCount.toLocaleString("ko")}</b>명이 다녀갔습니다.
        </>
      )}
    </p>
  );
}
