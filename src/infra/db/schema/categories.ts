import {
  mysqlTable,
  varchar,
  int,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";

// 카테고리 테이블. 글에서 계산한 집계 캐시이며 동기화가 다시 만든다.
export const categories = mysqlTable(
  "categories",
  {
    id: int("id").primaryKey().autoincrement(),
    name: varchar("name", { length: 255 }).notNull().unique(), // 표시명
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    icon: varchar("icon", { length: 50 }),
    postCount: int("post_count").notNull().default(0), // 활성 글 수의 집계 캐시
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [index("slug_idx").on(table.slug)]
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
