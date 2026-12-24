import { getRepositories } from "@/infra/db/repositories";
import { categoryIcons } from "@/infra/db/constants";
import { FolderSidebar } from "@/components/FolderSidebar";
import { isBuildPrerender } from "@/lib/build-prerender";
import { computeFolderPaths } from "@/lib/path-utils";

export async function FolderSidebarWrapper() {
  if (isBuildPrerender()) return null;

  // 조회 실패를 빈 값으로 바꾸면 사이드바가 빠진 화면이 캐시되므로 던진다.
  const { post } = getRepositories();
  const [postPaths, posts] = await Promise.all([
    post.getAllPostPaths(),
    post.getAllPostsForSidebar(),
  ]);

  return (
    <FolderSidebar
      folderPaths={computeFolderPaths(postPaths)}
      posts={posts}
      categoryIcons={categoryIcons}
    />
  );
}
