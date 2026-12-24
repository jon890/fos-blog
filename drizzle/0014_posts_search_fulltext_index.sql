-- posts 검색(MATCH(title, content, description))이 쓰는 FULLTEXT 인덱스를 만든다.
-- 띄어쓰기로 낱말을 나누는 기본 파서는 조사가 붙은 한국어를 찾지 못해 ngram 파서를 쓴다.
-- 불용어를 켠 채 만들면 a, i 가 든 두 글자 토큰이 빠져 java, api 같은 검색이 0건이 된다.
-- 이 설정은 인덱스를 만들 때 테이블에 저장된다. 뒤이어 실행할 마이그레이션도 같은 설정을 쓰도록 되돌리지 않는다.
SET SESSION innodb_ft_enable_stopword = OFF;
--> statement-breakpoint
-- 인덱스를 만든 뒤 적용 기록을 남기기 전에 끊겨도 다시 실행할 수 있게, 이미 있으면 건너뛴다.
SET @posts_search_ft_ddl = IF(
  EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'posts'
      AND INDEX_NAME = 'posts_search_ft_idx'
  ),
  'DO 0',
  'CREATE FULLTEXT INDEX `posts_search_ft_idx` ON `posts` (`title`, `content`, `description`) WITH PARSER ngram'
);
--> statement-breakpoint
PREPARE posts_search_ft_stmt FROM @posts_search_ft_ddl;
--> statement-breakpoint
EXECUTE posts_search_ft_stmt;
--> statement-breakpoint
DEALLOCATE PREPARE posts_search_ft_stmt;
