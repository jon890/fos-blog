"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type Ref,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils";
import { createCanvasSurface, measureText } from "./browser/canvas";
import type { HeroStage } from "./hero/hero-stage";
import type { HeroLabel, HeroPost, HeroProgress, HeroSceneName, HeroTarget, HeroTopic } from "./hero/types";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const LABEL_MARGIN = 8;

export interface HeroArtHandle {
  /** 글 찾기에서 다른 글을 찾는다. 다른 장면이 보이는 동안에는 다음에 돌아왔을 때 반영된다. */
  findNext(): void;
}

interface HeroArtProps {
  /**
   * 많이 읽은 순서로 넘긴다. 찾을 글과 달마다 내세울 글을 앞에서부터 고른다.
   * 배열이 바뀌면 그림을 처음부터 다시 시작하므로, 진행 상황을 그리느라 다시 렌더링할 때는 같은 배열을 넘긴다.
   */
  posts: readonly HeroPost[];
  topics: readonly HeroTopic[];
  scene: HeroSceneName;
  databaseSlow?: boolean;
  /** 옆의 글이 보일 진행 상황 */
  onProgress?: (progress: HeroProgress) => void;
  /**
   * 그림 위에 겹쳐 놓은 글. 넘기면 그림이 그 자리를 피한다.
   * 내용이 바뀌는 칸에는 data-hall-keep-clear 를 붙여 칸 전체를 비워 둔다.
   */
  textRef?: RefObject<HTMLElement | null>;
  className?: string;
  ref?: Ref<HeroArtHandle>;
}

/** 첫 화면의 움직이는 그림. 크기는 부모가 정하고, 그림은 그 칸을 채운다. */
export function HeroArt({
  posts,
  topics,
  scene,
  databaseSlow = false,
  onProgress,
  textRef,
  className,
  ref,
}: HeroArtProps) {
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const movingRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLAnchorElement>(null);
  const stageRef = useRef<HeroStage | null>(null);
  const layoutRef = useRef(() => {});
  const labelPosition = useRef<HeroLabel | null>(null);
  const latest = useRef({ scene, databaseSlow, onProgress });
  const [target, setTarget] = useState<HeroTarget | null>(null);

  useLayoutEffect(() => {
    latest.current = { scene, databaseSlow, onProgress };
  });

  const moveLabel = () => {
    const element = labelRef.current;
    const host = hostRef.current;
    const label = labelPosition.current;
    if (!element || !host) return;
    const visible = label !== null && label.opacity > 0.05;
    element.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    const fit = (value: number, room: number) => Math.round(Math.max(LABEL_MARGIN, Math.min(value, room - LABEL_MARGIN)));
    const x = fit(label.x, host.clientWidth - element.offsetWidth);
    const y = fit(label.y, host.clientHeight - element.offsetHeight);
    element.style.opacity = String(label.opacity);
    element.style.transform = `translate(${x}px, ${y}px)`;
  };
  // 이름표의 글이 바뀌면 크기도 바뀌므로 새 크기로 자리를 다시 잡는다.
  useLayoutEffect(moveLabel, [target]);

  useImperativeHandle(ref, () => ({ findNext: () => stageRef.current?.findNext() }), []);

  useEffect(() => {
    const host = hostRef.current;
    const stillCanvas = stillRef.current;
    const movingCanvas = movingRef.current;
    if (!host || !stillCanvas || !movingCanvas) return;
    const cleanups: (() => void)[] = [];
    let disposed = false;

    const start = async () => {
      const { HeroStage } = await import("./hero/hero-stage");
      if (disposed) return;
      const still = createCanvasSurface(stillCanvas);
      const moving = createCanvasSurface(movingCanvas);
      if (!still || !moving) return;

      const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
      const stage = new HeroStage({
        posts,
        topics,
        still,
        moving,
        clock: {
          request: (callback) => requestAnimationFrame(callback),
          cancel: (handle) => cancelAnimationFrame(handle),
        },
        reducedMotion: motionQuery.matches,
        onProgress: (progress) => latest.current.onProgress?.(progress),
        onLabel: (label) => {
          labelPosition.current = label;
          moveLabel();
          if (label) setTarget((current) => (isSameTarget(current, label.target) ? current : label.target));
        },
      });
      stageRef.current = stage;
      cleanups.push(() => {
        stage.dispose();
        stageRef.current = null;
        layoutRef.current = () => {};
      });
      stage.setDatabaseSlow(latest.current.databaseSlow);
      stage.show(latest.current.scene);

      const layout = () =>
        stage.resize(
          { width: host.clientWidth, height: host.clientHeight },
          textRef?.current ? measureText(textRef.current, host) : [],
        );
      layoutRef.current = layout;
      const resizeObserver = new ResizeObserver(layout);
      resizeObserver.observe(host);
      cleanups.push(() => resizeObserver.disconnect());

      let onScreen = false;
      const updateActive = () => stage.setActive(onScreen && document.visibilityState === "visible");
      const intersectionObserver = new IntersectionObserver((entries) => {
        onScreen = entries[entries.length - 1].isIntersecting;
        updateActive();
      });
      intersectionObserver.observe(host);
      cleanups.push(() => intersectionObserver.disconnect());
      document.addEventListener("visibilitychange", updateActive);
      cleanups.push(() => document.removeEventListener("visibilitychange", updateActive));

      const updateMotion = () => stage.setReducedMotion(motionQuery.matches);
      motionQuery.addEventListener("change", updateMotion);
      cleanups.push(() => motionQuery.removeEventListener("change", updateMotion));

      if (textRef?.current && document.fonts.status !== "loaded") {
        await document.fonts.ready;
        if (!disposed) layout();
      }
    };
    start().catch((error: unknown) => {
      // 그림은 꾸밈이다. 내려받지 못해도 옆의 글과 목록은 그대로 쓸 수 있다.
      console.error("첫 화면 그림을 그리지 못했습니다", error);
    });

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [posts, topics, textRef]);

  useEffect(() => {
    stageRef.current?.show(scene);
    // 장면마다 옆의 글이 달라 그림이 피할 자리도 달라진다.
    layoutRef.current();
  }, [scene]);
  useEffect(() => stageRef.current?.setDatabaseSlow(databaseSlow), [databaseSlow]);

  const pointAt = (event: { clientX: number; clientY: number }) => {
    const host = hostRef.current;
    if (!host) return null;
    const { left, top } = host.getBoundingClientRect();
    return stageRef.current?.pointAt(event.clientX - left, event.clientY - top) ?? null;
  };
  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === "touch") return;
    const pointed = pointAt(event);
    event.currentTarget.style.cursor = pointed && hrefOf(pointed) ? "pointer" : "";
    // 가리키는 동안 이름표가 마우스를 가로채지 않게 한다.
    if (labelRef.current) labelRef.current.style.pointerEvents = pointed ? "none" : "";
  };
  const handlePointerLeave = () => {
    if (labelRef.current) labelRef.current.style.pointerEvents = "";
    stageRef.current?.leave();
  };
  const holdLabel = (hold: boolean) => () => stageRef.current?.holdLabel(hold);

  return (
    <div ref={hostRef} className={cn("absolute inset-0 overflow-hidden", className)}>
      <canvas ref={stillRef} aria-hidden="true" className="absolute inset-0 size-full" />
      <canvas
        ref={movingRef}
        aria-hidden="true"
        className="absolute inset-0 size-full"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={(event) => {
          const pointed = pointAt(event);
          const href = pointed && hrefOf(pointed);
          if (href) router.push(href);
        }}
      />
      <Link
        ref={labelRef}
        href={(target && hrefOf(target)) || "/"}
        prefetch={false}
        style={{ visibility: "hidden" }}
        className="absolute top-0 left-0 z-[2] max-w-[220px] border-l-[5px] border-amber bg-on-field px-3 py-[9px] min-[900px]:max-w-[300px] min-[900px]:px-[15px] min-[900px]:pt-[11px] min-[900px]:pb-3"
        onPointerEnter={holdLabel(true)}
        onPointerLeave={holdLabel(false)}
        onFocus={holdLabel(true)}
        onBlur={holdLabel(false)}
      >
        {target && (
          <>
            {/* 바탕이 두 테마에서 모두 흰색이라 글자색도 바뀌지 않아야 한다. ink 와 mut 는 테마마다 달라 쓰지 않는다. */}
            <span className="block font-serif text-[15.5px] leading-[1.42] font-bold tracking-[-0.022em] text-[#11161b] min-[900px]:text-[17px]">
              {target.kind === "post" ? target.post.title : target.topic.label}
            </span>
            <small className="mt-[3px] block text-sm text-[#55616c]">{captionOf(target, topics)}</small>
          </>
        )}
      </Link>
    </div>
  );
}

const hrefOf = (target: HeroTarget) => (target.kind === "post" ? target.post.href : target.topic.href);

function captionOf(target: HeroTarget, topics: readonly HeroTopic[]) {
  if (target.kind === "month") {
    const [year, month] = target.month.split("-").map(Number);
    return `${year}년 ${month}월, ${target.count}편`;
  }
  const [year, month, day] = target.post.date.split("-").map(Number);
  const topic = topics.find(({ key }) => key === target.post.topic)?.label ?? target.post.topic;
  return `${topic}, ${year}년 ${month}월 ${day}일`;
}

function isSameTarget(a: HeroTarget | null, b: HeroTarget) {
  if (a?.kind === "post" && b.kind === "post") return a.post === b.post;
  if (a?.kind === "month" && b.kind === "month") return a.topic === b.topic && a.month === b.month;
  return false;
}
