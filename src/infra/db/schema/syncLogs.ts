import {
  mysqlTable,
  varchar,
  text,
  int,
  timestamp,
} from "drizzle-orm/mysql-core";

// 동기화 로그 테이블. 추가만 하고 최근 기록만 조회하므로 인덱스를 두지 않는다.
export const syncLogs = mysqlTable("sync_logs", {
  id: int("id").primaryKey().autoincrement(),
  status: varchar("status", { length: 50 }).notNull(), // 'success' | 'failed'
  postsAdded: int("posts_added").default(0),
  postsUpdated: int("posts_updated").default(0),
  postsDeleted: int("posts_deleted").default(0),
  commitSha: varchar("commit_sha", { length: 64 }), // sync된 HEAD commit SHA
  // 실패했을 때의 오류 메시지
  error: text("error"),
  // 최신 기록을 고르는 정렬에만 쓴다. DB 기본값을 유지해야 새 기록이 기존 기록보다 뒤에 온다.
  syncedAt: timestamp("synced_at").defaultNow(),
});

export type SyncLog = typeof syncLogs.$inferSelect;
export type CreateSyncLog = typeof syncLogs.$inferInsert;
export type UpdateSyncLog = Partial<typeof syncLogs.$inferInsert>;
