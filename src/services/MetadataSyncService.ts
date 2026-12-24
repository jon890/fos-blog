import { CategoryRepository } from "@/infra/db/repositories/CategoryRepository";
import { FolderRepository } from "@/infra/db/repositories/FolderRepository";
import { PostRepository } from "@/infra/db/repositories/PostRepository";
import { getCategoryIcon } from "@/infra/db/constants";
import logger from "@/lib/logger";
import type { SyncedPageChange } from "./PostSyncService";

const log = logger.child({ module: "MetadataSyncService" });

const README_NAMES = ["README.md", "readme.md", "README.MD", "Readme.md"];

type Readme = { content: string; sha: string };

type GithubApi = {
  getFileContent: (path: string) => Promise<Readme | null>;
};

type CategoryRepo = Pick<CategoryRepository, "syncAll">;
type FolderRepo = Pick<
  FolderRepository,
  "clearReadme" | "ensureFolder" | "getAll" | "upsert"
>;
type PostRepo = Pick<PostRepository, "getAllPostPaths" | "getCategoryStats">;

export type MetadataSyncResult = {
  changedReadmes: SyncedPageChange[];
};

export class MetadataSyncService {
  constructor(
    private categoryRepo: CategoryRepo,
    private folderRepo: FolderRepo,
    private postRepo: PostRepo,
    private githubApi: GithubApi,
  ) {}

  async refresh(): Promise<MetadataSyncResult> {
    await this.updateCategories();
    return { changedReadmes: await this.syncFolderReadmes() };
  }

  private async updateCategories(): Promise<void> {
    const stats = await this.postRepo.getCategoryStats();
    await this.categoryRepo.syncAll(
      stats.map((s) => ({
        name: s.category,
        slug: s.category,
        icon: getCategoryIcon(s.category),
        postCount: s.count,
      })),
    );
  }

  private async syncFolderReadmes(): Promise<SyncedPageChange[]> {
    log.info("폴더 README 동기화 중...");

    const postPaths = await this.postRepo.getAllPostPaths();

    // DB 는 폴더 경로의 대소문자를 구분하지 않으므로, 대소문자만 다른 경로는 한 폴더로 묶는다.
    // GitHub 은 구분하므로 README 는 묶인 경로마다 찾아본다.
    const folderPathVariants = new Map<string, Set<string>>();
    for (const path of postPaths) {
      const parts = path.split("/");
      for (let i = 1; i <= parts.length - 1; i++) {
        const folderPath = parts.slice(0, i).join("/");
        if (!folderPath) continue;
        const key = folderPath.toLowerCase();
        const variants = folderPathVariants.get(key) ?? new Set<string>();
        folderPathVariants.set(key, variants.add(folderPath));
      }
    }

    const existingFolderMap = new Map(
      Array.from(await this.folderRepo.getAll(), ([path, folder]) => [
        path.toLowerCase(),
        { ...folder, path },
      ]),
    );

    // 조회를 모두 마친 뒤 저장한다. 중간에 실패하면 먼저 저장한 README 는
    // 다음 동기화에서 바뀐 것으로 잡히지 않아 용어 역참조가 갱신되지 않는다.
    const folders: Array<{ key: string; folderPath: string; readme: Readme | null }> = [];
    for (const [key, variants] of folderPathVariants) {
      folders.push({ key, ...(await this.findReadme([...variants])) });
    }

    let synced = 0;
    const changedReadmes: SyncedPageChange[] = [];

    for (const { key, folderPath, readme: readmeContent } of folders) {
      const canonicalReadmePath = `${folderPath}/README.md`;
      const existing = existingFolderMap.get(key);

      if (readmeContent) {
        if (existing && existing.sha === readmeContent.sha) continue;
        await this.folderRepo.upsert(
          folderPath,
          readmeContent.content,
          readmeContent.sha,
        );
        changedReadmes.push({
          path: canonicalReadmePath,
          operation: "upsert",
        });
        synced++;
        log.info({ folderPath }, `README 동기화: ${folderPath}`);
      } else if (existing?.sha) {
        await this.folderRepo.clearReadme(folderPath);
        changedReadmes.push({
          path: canonicalReadmePath,
          operation: "delete",
        });
        log.info({ folderPath }, `README 삭제 반영: ${folderPath}`);
      } else {
        await this.folderRepo.ensureFolder(folderPath);
      }
    }

    for (const [key, existing] of existingFolderMap) {
      if (folderPathVariants.has(key) || !existing.sha) continue;
      const folderPath = existing.path;
      await this.folderRepo.clearReadme(folderPath);
      changedReadmes.push({
        path: `${folderPath}/README.md`,
        operation: "delete",
      });
      log.info({ folderPath }, `소멸한 폴더 README 삭제 반영: ${folderPath}`);
    }

    log.info({ synced }, `폴더 README ${synced}개 동기화 완료`);
    return changedReadmes;
  }

  private async findReadme(
    folderPaths: string[],
  ): Promise<{ folderPath: string; readme: Readme | null }> {
    for (const folderPath of folderPaths) {
      for (const readmeName of README_NAMES) {
        const readme = await this.githubApi.getFileContent(
          `${folderPath}/${readmeName}`,
        );
        if (readme) return { folderPath, readme };
      }
    }
    return { folderPath: folderPaths[0], readme: null };
  }
}
