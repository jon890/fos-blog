import {
  mysqlTable,
  varchar,
  int,
  timestamp,
  index,
  date,
} from "drizzle-orm/mysql-core";

// 방문 로그 테이블 (IP 중복 방지용)
// (pagePath, ipHash, visitedDate) 조합이 이미 있으면 visit_stats.visit_count 를 늘리지 않는다.
export const visitLogs = mysqlTable(
  "visit_logs",
  {
    id: int("id").primaryKey().autoincrement(),
    pagePath: varchar("page_path", { length: 500 }).notNull(),
    ipHash: varchar("ip_hash", { length: 64 }).notNull(), // SHA-256 해시. 원본 IP 는 저장하지 않는다
    // 한국 시간(Asia/Seoul) 기준 방문 날짜. 중복 판별과 오늘 방문자 집계에 쓴다.
    visitedDate: date("visited_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("visit_page_ip_date_idx").on(
      table.pagePath,
      table.ipHash,
      table.visitedDate
    ),
  ]
);

export type VisitLog = typeof visitLogs.$inferSelect;
export type NewVisitLog = typeof visitLogs.$inferInsert;
