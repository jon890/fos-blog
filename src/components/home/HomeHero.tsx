"use client";

import Link from "next/link";
import { useCallback, useId, useRef, useState, type KeyboardEvent } from "react";
import { HeroArt, type HeroArtHandle } from "@/components/hall/HeroArt";
import type {
  FindProgress,
  HeroPost,
  HeroProgress,
  HeroSceneName,
  HeroTopic,
  PileProgress,
  QueueProgress,
} from "@/components/hall/hero/types";
import { Button } from "@/components/ui/button";
import { FieldSection } from "@/components/ui/field-section";
import { Wrap } from "@/components/ui/wrap";
import { cn } from "@/lib/utils";
import { HOME_COPY } from "./copy";

const SCENES = ["find", "pile", "queue"] as const satisfies readonly HeroSceneName[];
const TAB_STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

/** 자바스크립트를 끄면 움직이지 않는 것(그림, 단추, 진행 상황)을 감춘다. */
const NEEDS_SCRIPT = "noscript:hidden";
const FIELD_LINK_CLASS =
  "text-on-field underline decoration-amber decoration-2 underline-offset-[5px]";

export type RelatedPosts = Partial<Record<HeroSceneName, Pick<HeroPost, "title" | "href">>>;

interface HomeHeroProps {
  /** 많이 읽은 순서. 배열이 바뀌면 그림이 처음부터 다시 시작한다. */
  posts: readonly HeroPost[];
  topics: readonly HeroTopic[];
  /** 글 한 편을 찾을 때 읽는 페이지 수 */
  depth: number;
  related: RelatedPosts;
}

interface ProgressByScene {
  find?: FindProgress;
  pile?: PileProgress;
  queue?: QueueProgress;
}

/** 첫 화면. 그림이 알리는 진행 상황을 옆의 글과 숫자로 옮긴다. */
export function HomeHero({ posts, topics, depth, related }: HomeHeroProps) {
  const id = useId();
  const textRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HeroArtHandle>(null);
  const tabRefs = useRef<Partial<Record<HeroSceneName, HTMLButtonElement | null>>>({});
  const [scene, setScene] = useState<HeroSceneName>("find");
  const [databaseSlow, setDatabaseSlow] = useState(false);
  const [progress, setProgress] = useState<ProgressByScene>({});

  const handleProgress = useCallback(
    (next: HeroProgress) => setProgress((current) => ({ ...current, [next.kind]: next })),
    [],
  );

  const handleTabKeyDown = (event: KeyboardEvent) => {
    const step = TAB_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = SCENES[(SCENES.indexOf(scene) + step + SCENES.length) % SCENES.length];
    setScene(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <FieldSection className="h-[min(780px,94svh)] min-h-[660px] tablet:flex tablet:h-auto tablet:min-h-0 tablet:flex-col">
      <div
        className={cn(
          "absolute inset-0 tablet:relative tablet:inset-auto tablet:order-2 tablet:h-[380px]",
          NEEDS_SCRIPT,
        )}
      >
        <HeroArt
          ref={artRef}
          posts={posts}
          topics={topics}
          scene={scene}
          databaseSlow={databaseSlow}
          onProgress={handleProgress}
          textRef={textRef}
        />
      </div>
      {/* 넓은 화면에서는 글이 그림 위에 겹치므로, 글이 없는 자리의 마우스는 그림이 받게 한다. */}
      <div ref={textRef} className="pointer-events-none relative flex h-full flex-col tablet:contents">
        <Wrap className="pt-32 tablet:order-1 tablet:pt-[100px]">
          <h1 className="pointer-events-auto w-fit text-[56px] leading-[1.24] font-extrabold tablet:text-[40px]">
            {HOME_COPY.headline.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h1>
          <p className="pointer-events-auto mt-[18px] w-fit max-w-[23em] text-[19px] leading-[1.65] font-medium text-on-field-mut tablet:max-w-none tablet:text-[17px]">
            {HOME_COPY.intro}
          </p>
        </Wrap>
        <Wrap className="mt-auto pb-11 tablet:order-3 tablet:mt-0 tablet:pt-1.5 tablet:pb-9 noscript:tablet:pt-4">
          <div
            data-hall-keep-clear=""
            className="pointer-events-auto min-h-[236px] w-[352px] tablet:min-h-[270px] tablet:w-full noscript:min-h-0!"
          >
            <div
              role="tablist"
              aria-label={HOME_COPY.scenePicker}
              className={cn("mb-4 flex gap-[22px]", NEEDS_SCRIPT)}
              onKeyDown={handleTabKeyDown}
            >
              {SCENES.map((name) => (
                <button
                  key={name}
                  ref={(element) => {
                    tabRefs.current[name] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`${id}-tab-${name}`}
                  aria-selected={name === scene}
                  aria-controls={`${id}-panel`}
                  tabIndex={name === scene ? 0 : -1}
                  onClick={() => setScene(name)}
                  className="min-h-10 border-b-[3px] border-transparent text-[16px] text-on-field-soft hover:text-on-field aria-selected:border-amber aria-selected:font-semibold aria-selected:text-on-field"
                >
                  {HOME_COPY.scenes[name]}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id={`${id}-panel`}
              aria-labelledby={`${id}-tab-${scene}`}
              className="text-[16px] leading-[1.65] font-medium text-on-field-mut"
            >
              {scene === "find" && (
                <FindPanel
                  postCount={posts.length}
                  depth={depth}
                  progress={progress.find}
                  onNext={() => artRef.current?.findNext()}
                />
              )}
              {scene === "pile" && <PilePanel progress={progress.pile} />}
              {scene === "queue" && (
                <QueuePanel
                  progress={progress.queue}
                  databaseSlow={databaseSlow}
                  onToggle={() => setDatabaseSlow((slow) => !slow)}
                />
              )}
              <RelatedPost post={related[scene]} />
            </div>
          </div>
        </Wrap>
      </div>
    </FieldSection>
  );
}

interface FindPanelProps {
  postCount: number;
  depth: number;
  progress?: FindProgress;
  onNext: () => void;
}

function FindPanel({ postCount, depth, progress, onNext }: FindPanelProps) {
  const { find } = HOME_COPY;
  if (postCount === 0) return <p>{find.empty}</p>;
  return (
    <>
      <p>{find.about(postCount, depth)}</p>
      <div className={NEEDS_SCRIPT}>
        <ol className="mt-3 font-normal">
          {Array.from({ length: depth }, (_, index) => {
            const isLeaf = index === depth - 1;
            const name = isLeaf ? find.pages.leaf : index === 0 ? find.pages.root : find.pages.middle;
            const read = progress !== undefined && progress.pagesRead > index;
            return (
              <li
                key={index}
                className={cn(
                  "flex justify-between gap-4 border-b border-on-field-line text-[15.5px] leading-[1.9]",
                  read ? "text-on-field" : "text-on-field-soft",
                )}
              >
                {name}
                <span className="font-mono text-[14.5px]">
                  {read && (isLeaf ? progress.post.date : find.branch(progress.branches[index]))}
                </span>
              </li>
            );
          })}
        </ol>
        <Button variant="field" className="mt-4" onClick={onNext}>
          {find.next}
        </Button>
      </div>
    </>
  );
}

function PilePanel({ progress }: { progress?: PileProgress }) {
  const { pile } = HOME_COPY;
  const [year, month] = progress?.month.split("-").map(Number) ?? [];
  return (
    <>
      <p>{pile.about}</p>
      {/* 달마다 제목의 길이가 달라도 아래 줄이 움직이지 않게 석 줄을 비워 둔다. */}
      <p className="mt-3 min-h-[3lh]">
        {progress && (
          <>
            {pile.month(year, month)}{" "}
            <strong className="font-semibold text-on-field">{pile.count(progress.count)}</strong>
            {pile.written}{" "}
            <Link href={progress.topPost.href} prefetch={false} className={FIELD_LINK_CLASS}>
              {shortTitle(progress.topPost.title)}
            </Link>
          </>
        )}
      </p>
    </>
  );
}

interface QueuePanelProps {
  progress?: QueueProgress;
  databaseSlow: boolean;
  onToggle: () => void;
}

function QueuePanel({ progress, databaseSlow, onToggle }: QueuePanelProps) {
  const { queue } = HOME_COPY;
  const numbers = [
    [queue.waiting, progress?.waiting ?? 0],
    [queue.working, progress?.working ?? 0],
    [queue.rejected, progress?.rejected ?? 0],
    [queue.response, queue.seconds((progress?.averageSeconds ?? 0).toFixed(1))],
  ];
  return (
    <>
      <p>{queue.about}</p>
      <dl className="mt-3 flex gap-[26px]">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[14.5px] font-normal text-on-field-soft">{label}</dt>
            <dd className="font-mono text-[25px] leading-[1.3] text-on-field">{value}</dd>
          </div>
        ))}
      </dl>
      <Button variant="field" className="mt-4" onClick={onToggle}>
        {databaseSlow ? queue.restore : queue.slowDown}
      </Button>
    </>
  );
}

function RelatedPost({ post }: { post?: RelatedPosts[HeroSceneName] }) {
  if (!post) return null;
  return (
    <p className="mt-3">
      {HOME_COPY.relatedPost}{" "}
      <Link href={post.href} prefetch={false} className={FIELD_LINK_CLASS}>
        {shortTitle(post.title)}
      </Link>
    </p>
  );
}

/** 좁은 칸에서는 제목의 부제를 뺀다. */
const shortTitle = (title: string) => title.split(/[:：]/)[0].trim();
