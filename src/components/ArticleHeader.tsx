import Link from "next/link";
import { getTopic } from "@/lib/category-meta";
import { formatDate } from "@/lib/date-utils";
import { AUTHOR } from "@/lib/site";
import { ArticleHeaderArt } from "./hall/ArticleHeaderArt";
import { FieldSection } from "./ui/field-section";
import { PostDate } from "./ui/post-date";
import { PostMeta } from "./ui/post-meta";

interface ArticleHeaderProps {
  /** 글 경로. 그림의 배치를 정한다 */
  path: string;
  category: string;
  title: string;
  createdAt: Date | null;
  /** 구조화 데이터의 dateModified 와 같은 값 */
  updatedAt: Date | null;
  readTimeMinutes: number;
  viewCount: number;
  series?: { name: string; order: number; total: number } | null;
}

const LINK = "decoration-2 underline-offset-[6px] hover:underline";

/** 글 머리. 대표 그림이 있는 글도 여기에는 언제나 그린 그림을 둔다. */
export function ArticleHeader({
  path,
  category,
  title,
  createdAt,
  updatedAt,
  readTimeMinutes,
  viewCount,
  series,
}: ArticleHeaderProps) {
  const topic = getTopic(category);
  const updatedOn = formatDate(updatedAt);

  return (
    <FieldSection color={topic.color}>
      <ArticleHeaderArt title={title} path={path} background={topic.color} topicScene={topic.scene}>
        <h1 className="max-w-[12.4em] text-[54px] leading-[1.3] narrow:text-[46px] phone:text-[36px]">{title}</h1>
        {series && (
          <p className="mt-5 text-[17px] font-semibold">
            <Link href={`/series/${encodeURIComponent(series.name)}`} className={LINK}>
              {series.name} 시리즈 {series.order}/{series.total}
            </Link>
          </p>
        )}
        <PostMeta category={category} date={createdAt} views={viewCount} tone="field" className={series ? "mt-2" : "mt-5"}>
          {updatedOn && updatedOn !== formatDate(createdAt) && (
            <span>
              <PostDate value={updatedAt} /> 수정
            </span>
          )}
          <Link href="/about" rel="author" className={LINK}>
            {AUTHOR.name}
          </Link>
          <span>읽는 데 {readTimeMinutes}분</span>
        </PostMeta>
      </ArticleHeaderArt>
    </FieldSection>
  );
}
