import { CoverArt } from "@/components/hall/CoverArt";
import type { PostData } from "@/infra/db/types";
import { getTopic } from "@/lib/category-meta";
import { cn } from "@/lib/utils";
import { ThumbnailArt } from "./ThumbnailArt";

interface PostArtProps {
  post: Pick<PostData, "title" | "path" | "category" | "thumbnailUrl">;
  sizes: string;
  /** 그림 칸의 크기 */
  className?: string;
}

/** 글에 붙는 그림. 대표 그림이 있으면 그것을, 없으면 제목의 개념을 그린 그림을 보인다. */
export function PostArt({ post, sizes, className }: PostArtProps) {
  const { color, scene } = getTopic(post.category);
  const cover = (
    <CoverArt
      title={post.title}
      path={post.path}
      background={color}
      topicScene={scene}
      className="aspect-auto h-full"
    />
  );
  const thumbnail = post.thumbnailUrl?.trim();
  return (
    <div aria-hidden="true" className={cn("relative overflow-hidden bg-soft", className)}>
      {thumbnail ? <ThumbnailArt src={thumbnail} sizes={sizes} fallback={cover} /> : cover}
    </div>
  );
}
