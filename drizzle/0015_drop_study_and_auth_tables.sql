-- 학습자료와 관리자 로그인의 테이블을 지운다.
-- 외래 키가 있는 자식 테이블부터 지우고, 이미 지운 DB에서도 성공하도록 IF EXISTS를 붙였다.
DROP TABLE IF EXISTS `study_publications`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_recommendation_items`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_recommended_materials`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_recommendation_topics`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_recommendation_control`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_recommendation_runs`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_request_receipts`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_material_states`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_material_tags`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_material_sources`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_source_cursors`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_materials`;--> statement-breakpoint
DROP TABLE IF EXISTS `study_sources`;--> statement-breakpoint
DROP TABLE IF EXISTS `auth_account`;--> statement-breakpoint
DROP TABLE IF EXISTS `auth_session`;--> statement-breakpoint
DROP TABLE IF EXISTS `auth_verification`;--> statement-breakpoint
DROP TABLE IF EXISTS `auth_user`;
