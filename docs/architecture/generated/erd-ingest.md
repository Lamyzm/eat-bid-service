<!-- 생성물이다. 직접 편집하지 않고 `pnpm architecture:erd:write`로 다시 만든다. 원천: packages/db/drizzle/20261231023127_value_model_score_round_tickets/snapshot.json -->
# `ingest` 스키마 ERD

Drizzle 마이그레이션 `20261231023127_value_model_score_round_tickets`의 snapshot에서 만든 표·컬럼·외래키 그림이다. 표 21개.
다른 스키마의 표는 관계선에만 `schema__table`로 나타난다. 의미와 불변식은
[domain-and-data.md](../domain-and-data.md)와 [수집 쓰기 지도](../ingestion-write-map.md)가 설명한다.

```mermaid
erDiagram
    attempt_first_seen {
        varchar_64 source_system PK
        text external_bid_id PK
        uuid first_run_id FK
        bigint first_observation_id FK
        timestamptz first_listed_at
        timestamptz bid_opened_at
        uuid prior_run_id FK
        boolean prior_in_window
    }
    attempt_watch_call {
        varchar_64 source_system PK
        text external_bid_id PK
        integer failed_count
        uuid last_run_id FK
        bigint last_observation_id FK
        varchar_64 last_reason_code
        timestamptz updated_at
    }
    collection_source {
        smallint collection_source_id PK
        varchar_32 source UK
        varchar_32 mode UK
        integer expected_interval_minutes
        integer min_items
        integer productive_stale_after_minutes
        smallint productive_stale_min_runs
        boolean judge_weekdays_only
        smallint judge_start_hour
        smallint judge_end_hour
        varchar_32 rule_version
        text evidence
    }
    normalization_attempt {
        bigint normalization_attempt_id PK
        uuid run_id FK, UK
        bigint observation_id FK, UK
        varchar_128 parser_version UK
        varchar_16 status
        timestamptz attempted_at
        char_64 schema_fingerprint
        text quarantine_reason
    }
    normalization_attempt_record {
        bigint normalization_attempt_id PK, FK
        bigint normalized_record_id PK, FK
    }
    normalized_record {
        bigint normalized_record_id PK
        bigint observation_id FK, UK
        varchar_64 record_type UK
        text source_entity_id UK
        jsonb normalized_payload
        varchar_128 parser_version UK
        timestamptz normalized_at
    }
    publication {
        uuid publication_id PK
        uuid run_id FK, UK
        varchar_16 status
        timestamptz validated_at
        timestamptz activated_at
        bigint expected_count
        bigint normalized_count
        bigint published_count
        integer excluded_count
        char_64 canonical_fingerprint
        varchar_128 projector_version
        integer projected_member_count
        timestamptz projection_progressed_at
    }
    publication_exclusion {
        uuid publication_id PK, FK
        bigint observation_id PK, FK
        bigint normalized_record_id FK
        varchar_16 stage
        text reason_code
        text reason
        timestamptz created_at
    }
    publication_record {
        uuid publication_id PK, FK
        bigint normalized_record_id PK, FK
    }
    raw_blob {
        char_64 content_sha256 PK
        text object_key UK
        bigint byte_length
        varchar_255 content_type
        varchar_64 content_encoding
        timestamptz stored_at
    }
    raw_observation {
        bigint observation_id PK
        uuid run_id FK
        bigint request_unit_id FK
        varchar_64 source
        text endpoint
        jsonb request_params
        timestamptz fetched_at
        bigint http_status
        char_64 content_sha256 FK
    }
    replay_input {
        uuid run_id PK, FK
        bigint observation_id PK, FK
    }
    request_unit {
        bigint request_unit_id PK, UK
        uuid run_id FK, UK
        varchar_64 source UK
        text endpoint UK
        jsonb request_params
        char_64 request_params_hash UK
        bigint expected_count
        bigint observed_count
        integer attempt_count
        varchar_16 status
    }
    run {
        uuid run_id PK
        varchar_32 mode
        varchar_16 status
        varchar_64 build_sha
        varchar_128 parser_version
        text workflow_name
        timestamptz started_at
        timestamptz ended_at
        varchar_64 failure_category
        bigint expected_count
        bigint captured_count
        bigint published_count
        integer excluded_count
    }
    source_hold {
        bigint hold_id PK
        varchar_32 source
        varchar_32 reason
        text detail
        timestamptz held_at
        uuid held_by_run_id
        timestamptz release_after
        timestamptz released_at
    }
    source_release {
        uuid source_release_id PK
        varchar_64 source UK
        varchar_128 release_name UK
        varchar_16 status
        timestamptz as_of
        char_64 manifest_sha256
        timestamptz sealed_at
        varchar_64 failure_category
    }
    source_release_dataset {
        uuid source_release_id PK, FK
        text endpoint
        varchar_128 dataset PK
        varchar_64 record_type
        varchar_128 parser_version
        char_64 schema_fingerprint
        bigint expected_count
        bigint observed_count
        bigint normalized_count
        bigint quarantined_count
        boolean required
    }
    source_release_observation {
        uuid source_release_id PK, FK
        bigint observation_id PK, FK
    }
    source_release_run {
        uuid source_release_id PK, FK
        uuid run_id PK, FK
    }
    watch_control {
        varchar_32 line PK
        timestamptz paused_at
        timestamptz paused_until
        text paused_by
        text pause_reason
        timestamptz backoff_since
        timestamptz acknowledged_at
        text acknowledged_by
        timestamptz updated_at
    }
    watch_tick {
        bigint tick_id PK
        uuid workflow_uid UK
        varchar_32 line
        timestamptz started_at
        timestamptz ended_at
        varchar_16 outcome
        uuid discovery_run_id FK
        uuid detail_run_id FK
        integer new_count
        integer source_calls
        varchar_32 failure_category
    }
    normalization_attempt ||--o{ normalization_attempt_record : "normalization_attempt_id"
    normalized_record ||--o{ core__auction_revision : "normalized_record_id"
    normalized_record ||--o{ normalization_attempt_record : "normalized_record_id"
    normalized_record ||--o{ publication_exclusion : "normalized_record_id"
    normalized_record ||--o{ publication_record : "normalized_record_id"
    publication ||--o{ mart__build : "publication_id"
    publication ||--o{ publication_exclusion : "publication_id"
    publication ||--o{ publication_record : "publication_id"
    raw_blob ||--o{ raw_observation : "content_sha256"
    raw_observation ||--o{ attempt_first_seen : "first_observation_id"
    raw_observation ||--o{ attempt_watch_call : "last_observation_id"
    raw_observation ||--o{ core__auction_attempt_link : "observation_id"
    raw_observation ||--o{ core__auction_revision : "observation_id"
    raw_observation ||--o{ core__award_decision : "observation_id"
    raw_observation ||--o{ core__bid_submission : "observation_id"
    raw_observation ||--o{ core__code_label_observation : "observation_id"
    raw_observation ||--o{ core__code_mapping : "evidence_observation_id"
    raw_observation ||--o{ core__code_value_coordinate : "evidence_observation_id"
    raw_observation ||--o{ core__organization_identifier : "observation_id"
    raw_observation ||--o{ core__reserve_price_draw : "observation_id"
    raw_observation ||--o{ core__source_supplier_account : "observation_id"
    raw_observation ||--o{ mart__open_auction_snapshot : "observation_id"
    raw_observation ||--o{ normalization_attempt : "observation_id"
    raw_observation ||--o{ normalized_record : "observation_id"
    raw_observation ||--o{ publication_exclusion : "observation_id"
    raw_observation ||--o{ replay_input : "observation_id"
    raw_observation ||--o{ source_release_observation : "observation_id"
    request_unit ||--o{ raw_observation : "request_unit_id"
    request_unit ||--o{ raw_observation : "request_unit_id, run_id"
    run ||--o{ attempt_first_seen : "first_run_id"
    run ||--o{ attempt_first_seen : "prior_run_id"
    run ||--o{ attempt_watch_call : "last_run_id"
    run ||--o{ normalization_attempt : "run_id"
    run ||--o{ publication : "run_id"
    run ||--o{ raw_observation : "run_id"
    run ||--o{ replay_input : "run_id"
    run ||--o{ request_unit : "run_id"
    run ||--o{ source_release_run : "run_id"
    run ||--o{ watch_tick : "detail_run_id"
    run ||--o{ watch_tick : "discovery_run_id"
    source_release ||--o{ core__code_release : "source_release_id"
    source_release ||--o{ mart__build : "source_release_id"
    source_release ||--o{ source_release_dataset : "source_release_id"
    source_release ||--o{ source_release_observation : "source_release_id"
    source_release ||--o{ source_release_run : "source_release_id"
```
