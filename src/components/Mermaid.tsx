"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Maximize2 } from "lucide-react";
import { MermaidZoomModal } from "./mermaid/MermaidZoomModal";
import { Button } from "./ui/button";

const FONT_SIZE = "16px";
/**
 * 화면에 이만큼 가까워지면 그린다.
 * 느린 통신에서 도구를 받아 그리는 데 2초쯤 걸려, 빠르게 내려도 화면에 들어오기 전에 끝나는 거리로 잡았다.
 */
const RENDER_MARGIN = "4000px 0px";

interface MermaidProps {
  chart: string;
}

/** 다이어그램에 쓸 색과 글꼴을 디자인 토큰에서 읽는다. 어두운 테마에서는 토큰의 값이 바뀐다. */
function readThemeVariables() {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  const [bg, ink, mut, soft] = ["--color-bg", "--color-ink", "--color-mut", "--color-soft"].map(token);
  const variables = {
    background: bg,
    primaryColor: soft,
    primaryTextColor: ink,
    primaryBorderColor: ink,
    secondaryColor: bg,
    tertiaryColor: bg,
    lineColor: mut,
    textColor: ink,
    noteBkgColor: bg,
    noteTextColor: ink,
    noteBorderColor: mut,
    edgeLabelBackground: bg,
    clusterBkg: bg,
    clusterBorder: mut,
    fontFamily: token("--font-sans"),
    fontSize: FONT_SIZE,
  };
  // 빈 값을 넘기면 mermaid 가 색을 계산하다 멈춘다.
  return Object.fromEntries(Object.entries(variables).filter(([, value]) => value));
}

/** mermaid 는 글자 폭을 재서 상자를 그린다. 글꼴이 늦게 오면 글자가 잘리므로 쓸 글자를 먼저 받는다. */
async function loadChartFont(chart: string, fontFamily?: string) {
  if (!document.fonts || !fontFamily) return;
  // 받지 못하면 대체 글꼴로 재고 그린다.
  await document.fonts.load(`${FONT_SIZE} ${fontFamily}`, chart).catch(() => []);
}

export function Mermaid({ chart }: MermaidProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [svg, setSvg] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const { resolvedTheme } = useTheme();

  // mermaid 는 글의 나머지 스크립트를 합친 만큼 크다. 다이어그램까지 읽지 않으면 내려받지 않는다.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setIsNear(true);
        observer.disconnect();
      },
      { rootMargin: RENDER_MARGIN },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isNear) return;
    let stale = false;

    const renderChart = async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        const themeVariables = readThemeVariables();
        await loadChartFont(chart, themeVariables.fontFamily);
        if (stale) return;

        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          themeVariables: { ...themeVariables, darkMode: resolvedTheme === "dark" },
          // 상태 다이어그램의 상자는 mermaid 의 더 좁은 규칙이 둥글게 그린다.
          themeCSS: "rect { rx: 0 !important; ry: 0 !important; }",
          securityLevel: "loose",
          // 끄지 않으면 문법 오류가 날 때 mermaid 가 오류 그림을 body 끝에 남긴다.
          suppressErrorRendering: true,
        });
        const id = `mermaid-${Math.random().toString(36).slice(2, 11)}`;
        const { svg } = await mermaid.render(id, chart);
        if (stale) return;
        setSvg(svg);
        setErrorMessage(null);
      } catch (error) {
        console.error("Failed to render mermaid chart:", error);
        if (stale) return;
        setErrorMessage(
          error instanceof Error ? error.message : "Mermaid rendering error",
        );
      }
    };

    renderChart();
    return () => {
      stale = true;
    };
  }, [chart, resolvedTheme, isNear]);

  const canZoom = Boolean(svg) && errorMessage === null;

  return (
    <div ref={rootRef}>
      {errorMessage === null ? (
        <div
          className="mermaid flex justify-center overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        // 오류 문구에는 다이어그램 원문이 들어 있어 HTML 로 넣지 않는다.
        <div className="mermaid overflow-x-auto">
          <pre className="text-[15px] text-red">{errorMessage}</pre>
        </div>
      )}
      {/* 자바스크립트를 끄면 그림 대신 원문을 보인다 */}
      <noscript>
        <pre className="bg-soft p-5 text-[15px] leading-[1.75]">{chart}</pre>
      </noscript>

      {/* 다이어그램과 겹치지 않게 아래 줄에 둔다. 다이어그램이 낮으면 위에 겹친다. */}
      {canZoom && (
        <div className="mt-2 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setIsZoomOpen(true)}
            aria-label="다이어그램 확대 보기"
          >
            <Maximize2 />
            확대
          </Button>
        </div>
      )}

      {isZoomOpen && (
        <MermaidZoomModal
          svg={svg}
          label="다이어그램 확대 보기"
          onClose={() => setIsZoomOpen(false)}
        />
      )}
    </div>
  );
}
