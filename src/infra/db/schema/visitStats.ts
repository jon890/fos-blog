import {
  mysqlTable,
  varchar,
  int,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

// 방문 통계 테이블 (집계용). 하루 단위로 중복을 뺀 방문 수를 페이지별로 누적한다.
export const visitStats = mysqlTable(
  "visit_stats",
  {
    id: int("id").primaryKey().autoincrement(),
    pagePath: varchar("page_path", { length: 500 }).notNull(),
    visitCount: int("visit_count").notNull().default(0),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    uniqueIndex("visit_stats_page_path_idx").on(table.pagePath),
    // 인기 글 offset 페이징용. 조회수가 같으면 경로 순서로 고정한다 (ADR-002).
    index("visit_stats_count_path_idx").on(
      sql`${table.visitCount} DESC`,
      sql`${table.pagePath} ASC`,
    ),
  ]
);

export type VisitStat = typeof visitStats.$inferSelect;
export type NewVisitStat = typeof visitStats.$inferInsert;
