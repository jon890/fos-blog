import {
  mysqlTable,
  varchar,
  text,
  int,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";

// 댓글 테이블. 저장하고 표시하는 규칙은 docs/pages/post-detail.md 의 "댓글" 참고.
// posts 로 가는 FK 를 두지 않는다. 동기화가 글을 내려도 댓글은 보존한다.
export const comments = mysqlTable(
  "comments",
  {
    id: int("id").primaryKey().autoincrement(),
    postSlug: varchar("post_slug", { length: 500 }).notNull(), // posts.path 를 가리키는 논리적 참조
    nickname: varchar("nickname", { length: 100 }).notNull(),
    password: varchar("password", { length: 255 }).notNull(), // bcrypt 해시. 원본은 저장하지 않는다
    // 입력한 글자 그대로 저장한다. HTML 로 바꾸는 일은 화면의 JSX 가 한다.
    content: text("content").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [index("post_slug_idx").on(table.postSlug)]
);

export type Comment = typeof comments.$inferSelect;
export type NewComment = typeof comments.$inferInsert;
