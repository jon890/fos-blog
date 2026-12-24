import { getDb } from "@/infra/db";
import * as githubApi from "@/infra/github/api";
import { PostRepository } from "@/infra/db/repositories/PostRepository";
import { CategoryRepository } from "@/infra/db/repositories/CategoryRepository";
import { FolderRepository } from "@/infra/db/repositories/FolderRepository";
import { SyncLogRepository } from "@/infra/db/repositories/SyncLogRepository";
import { GlossaryRepository } from "@/infra/db/repositories/GlossaryRepository";
import { PostSyncService, type PostSyncOptions } from "./PostSyncService";
import { MetadataSyncService } from "./MetadataSyncService";
import { SyncService } from "./SyncService";
import { GlossarySyncService } from "./GlossarySyncService";

export function createSyncService(options?: PostSyncOptions): SyncService {
  const db = getDb();
  const postRepo = new PostRepository(db);
  const categoryRepo = new CategoryRepository(db);
  const folderRepo = new FolderRepository(db);
  const syncLogRepo = new SyncLogRepository(db);
  const glossaryRepo = new GlossaryRepository(db);

  return new SyncService(
    new PostSyncService(postRepo, githubApi, options),
    new MetadataSyncService(categoryRepo, folderRepo, postRepo, githubApi),
    new GlossarySyncService(glossaryRepo, githubApi, postRepo, folderRepo),
    syncLogRepo,
    githubApi,
  );
}

export { PostSyncService } from "./PostSyncService";
export type { PostSyncOptions, PostSyncResult, SyncedPageChange } from "./PostSyncService";
export { MetadataSyncService } from "./MetadataSyncService";
export type { MetadataSyncResult } from "./MetadataSyncService";
export { SyncService } from "./SyncService";
export type { SyncResult } from "./SyncService";
export { GlossarySyncService } from "./GlossarySyncService";
export type {
  GlossaryDefinitionSyncResult,
  GlossaryMentionSyncInput,
  GlossaryMentionSyncResult,
  GlossarySyncMode,
} from "./GlossarySyncService";
export { createGlossaryService, GlossaryService } from "./GlossaryService";
export type {
  GlossaryPageData,
  GlossaryPageMention,
  GlossaryPageTerm,
} from "./GlossaryService";
export {
  glossaryFileSchema,
  glossaryTermSchema,
  parseGlossaryFile,
} from "./glossary-schema";
export type { GlossaryFile, GlossaryTermInput } from "./glossary-schema";
export { createStatsService } from "./StatsService";
export type { SiteStats } from "./StatsService";
export { createRSSService, createDefaultRSSService } from "./RSSService";
export type { RSSPostData } from "./RSSService";
