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
            totalCount: json.totalCount,
            todayCount: json.todayCount,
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
      {data && `오늘 ${data.todayCount.toLocaleString("ko")}명, 지금까지 ${data.totalCount.toLocaleString("ko")}명이 다녀갔습니다.`}
    </p>
  );
}
