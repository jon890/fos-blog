import { CoverArt } from "@/components/hall/CoverArt";
import { getTopic } from "@/lib/category-meta";
import { ThumbnailArt } from "./ThumbnailArt";

interface PostArtProps {
  path: string;
  title: string;
  thumbnailUrl?: string | null;
  /** 그림 칸의 폭. 정하지 않으면 PostRow 의 그림 자리에 맞춘다. */
  sizes?: string;
}

/**
 * 글에 붙는 그림. 대표 그림이 있으면 그것을, 없거나 받지 못하면 제목의 개념을 그린 그림을 보인다.
 * 부모가 정한 칸을 채우므로 부모는 `relative` 와 크기를 갖는다.
 */
export function PostArt({ path, title, thumbnailUrl, sizes = "(max-width: 600px) 104px, 184px" }: PostArtProps) {
  const { color, scene } = getTopic(path);
  const cover = (
    <CoverArt title={title} path={path} background={color} topicScene={scene} className="aspect-auto size-full" />
  );
  const src = thumbnailUrl?.trim();
  return src ? <ThumbnailArt src={src} sizes={sizes} fallback={cover} /> : cover;
}
