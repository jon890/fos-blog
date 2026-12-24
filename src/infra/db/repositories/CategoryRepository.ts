import { desc, notInArray, sql } from "drizzle-orm";
import { getCategoryIcon } from "../constants";
import { categories } from "../schema";
import type { CategoryData } from "../types";
import { BaseRepository } from "./BaseRepository";

export class CategoryRepository extends BaseRepository {
  async getCategories(): Promise<CategoryData[]> {
    const result = await this.db
      .select()
      .from(categories)
      .orderBy(desc(categories.postCount));

    return result.map((cat) => ({
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon || getCategoryIcon(cat.name),
      count: cat.postCount,
    }));
  }

  getCategoryIcon(category: string): string {
    return getCategoryIcon(category);
  }

  async syncAll(
    stats: Array<{ name: string; slug: string; icon: string | null; postCount: number }>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      if (stats.length > 0) {
        await tx
          .insert(categories)
          .values(stats)
          .onDuplicateKeyUpdate({
            set: {
              slug: sql`VALUES(${categories.slug})`,
              icon: sql`VALUES(${categories.icon})`,
              postCount: sql`VALUES(${categories.postCount})`,
            },
          });
      }

      const currentNames = stats.map((s) => s.name);
      if (currentNames.length === 0) {
        await tx.delete(categories);
      } else {
        await tx
          .delete(categories)
          .where(notInArray(categories.name, currentNames));
      }
    });
  }
}
