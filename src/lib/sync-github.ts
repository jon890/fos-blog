import type { PostSyncOptions, SyncService } from "@/services";
import { createSyncService } from "@/services";

type SyncRun = ReturnType<SyncService["sync"]>;

let lastRun: Promise<unknown> = Promise.resolve();

/**
 * 동기화를 한 번에 하나씩 실행한다.
 * 겹쳐 실행하면 같은 새 글을 두 번 추가하려다 한쪽이 중복 키 오류로 실패한다.
 * 앞 실행의 결과를 함께 쓰지 않는 이유는, 그사이 올라온 커밋을 앞 실행이 보지 못하기 때문이다.
 */
export function syncGitHubToDatabase(options?: PostSyncOptions): SyncRun {
  const run = lastRun.then(() => createSyncService(options).sync());
  lastRun = run.catch(() => undefined);
  return run;
}
