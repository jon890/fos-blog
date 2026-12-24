import type { PostSyncOptions, SyncService } from "@/services";
import { createSyncService } from "@/services";

export async function syncGitHubToDatabase(
  options?: PostSyncOptions,
): ReturnType<SyncService["sync"]> {
  return createSyncService(options).sync();
}
