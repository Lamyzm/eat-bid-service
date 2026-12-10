-- 느린 질의 관측(#346, ADR 0082). 확장 생성은 Drizzle 스키마가 선언하지 못하므로 생성된 이 파일에 손으로 더했다.
-- 다음 generate는 snapshot만 비교하므로 이 줄을 모르고 지우지도 않는다.
--
-- pg_stat_statements는 신뢰 확장이 아니다(PostgreSQL 16 `pg_available_extension_versions.trusted = false`, 2026-12-08
-- 로컬 실측: NOSUPERUSER 역할은 "Must be superuser to create this extension"). 운영 migrator는 superuser가 아니므로
-- 운영에서는 superuser가 배포 전에 한 번 만들어 둔다(infra/product/secret-contract.md bootstrap). 그러면 이 줄은
-- "already exists, skipping"으로 지나간다. 사람 단계를 빠뜨린 환경에서는 이 migration이 권한 오류로 멈춘다 —
-- 조용히 건너뛰면 감시가 눈먼 채 배포된다.
--
-- 확장 뷰는 PUBLIC에 SELECT가 열린 채 public에 생긴다. API 역할의 readiness 계약은 public 표 권한을 거부하므로
-- infra/base/db-provisioning.sql이 PUBLIC 권한을 거두고 읽을 역할에만 준다.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA public;
--> statement-breakpoint
CREATE TABLE "monitoring"."statement_watch" (
	"role_oid" bigint,
	"query_id" bigint,
	"calls" bigint NOT NULL,
	"total_exec_ms" double precision NOT NULL,
	"slow" boolean NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"called_at" timestamp with time zone NOT NULL,
	CONSTRAINT "monitoring_statement_watch_pkey" PRIMARY KEY("role_oid","query_id"),
	CONSTRAINT "monitoring_statement_watch_counts_nonnegative" CHECK ("calls" >= 0 and "total_exec_ms" >= 0)
);
