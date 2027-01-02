<!-- 생성물이다. 직접 편집하지 않고 `pnpm architecture:erd:write`로 다시 만든다. 원천: packages/db/drizzle/20270102091041_firm_value_comparison/snapshot.json -->
# `mart` 스키마 ERD

Drizzle 마이그레이션 `20270102091041_firm_value_comparison`의 snapshot에서 만든 표·컬럼·외래키 그림이다. 표 25개.
다른 스키마의 표는 관계선에만 `schema__table`로 나타난다. 의미와 불변식은
[domain-and-data.md](../domain-and-data.md)와 [수집 쓰기 지도](../ingestion-write-map.md)가 설명한다.

```mermaid
erDiagram
    build {
        bigint build_id PK
        varchar_64 mart_name UK
        uuid source_release_id FK, UK
        uuid publication_id FK, UK
        varchar_32 calc_version UK
        varchar_64 builder_version
        varchar_64 region_scheme
        varchar_16 status
        timestamptz as_of
        timestamptz started_at
        timestamptz computed_at
        timestamptz fill_started_at
        timestamptz fill_finished_at
        integer projecting_publication_count
        timestamptz activated_at
        timestamptz superseded_at
        bigint row_count
        timestamptz retain_until
        varchar_64 failure_category
    }
    build_coverage {
        bigint build_id FK, UK
        bigint region_code_value_id FK, UK
        date month_kst UK
        bigint expected_count
        bigint observed_count
        bigint normalized_count
        bigint quarantined_count
        varchar_16 coverage
    }
    build_exclusion_month {
        bigint build_id PK, FK
        date month_kst PK
        bigint excluded_auction_count
        bigint unresolved_auction_count
    }
    build_item_words {
        bigint build_id PK, FK
        varchar_32 words_version
    }
    build_stale_auction {
        bigint build_id PK, FK
        bigint auction_attempt_id PK, FK
        bigint auction_revision_id FK
        timestamptz excluded_observed_at
        timestamptz reflected_observed_at
    }
    build_vocabulary_gap {
        bigint build_id PK, FK
        varchar_128 scheme_namespace PK
        text fragment PK
        bigint row_count
    }
    eligibility_area_period_summary {
        bigint build_id PK, FK
        bigint eligibility_area_code_value_id PK
        varchar_8 period PK
        date period_from_kst
        date period_through_kst
        integer round_count
        integer organization_count
        integer awarded_round_count
        numeric_9_1 participant_count_median
        numeric_9_4 awarded_bid_rate_median
        numeric_9_4 above_floor_pp_median
        integer bid_count
        integer below_floor_bid_count
    }
    eligibility_round {
        bigint build_id PK, FK
        bigint auction_attempt_id PK
        bigint eligibility_area_code_value_id PK
        timestamptz opened_at
        timestamptz deadline_at
        bigint organization_id
        bigint award_method_code_value_id
        numeric_6_3 floor_rate
        bigint item_class_code_value_id
        numeric_18_2 base_amount
        char_3 currency
        integer participant_count
        integer bid_count
        integer below_floor_bid_count
        varchar_16 result
        bigint winner_supplier_party_id
        numeric_9_4 awarded_bid_rate
        numeric_9_4 above_floor_pp
        boolean joint_area
        boolean whole_sido
    }
    firm_period_summary {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        date period_from_kst
        date period_through_kst
        text supplier_label
        integer bid_count
        integer awarded_count
        numeric_18_12 average_award_count
        integer next_rank_count
        integer below_floor_count
        numeric_18_2 awarded_amount
        char_3 currency
        timestamptz last_opened_at
        numeric_6_4 high_bid_floor_multiplier
        integer high_bid_count
        integer high_bid_awarded_count
        numeric_18_12 high_bid_average_award_count
        integer recommendable_bid_count
        integer unknown_floor_bid_count
        bigint_array seat_area_code_value_ids
        bigint main_area_code_value_id
        integer main_area_bid_count
        integer single_item_bid_count
        integer several_item_bid_count
        bigint first_item_code_value_id
        integer first_item_bid_count
        bigint second_item_code_value_id
        integer second_item_bid_count
    }
    firm_round_entry {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        timestamptz opened_at PK
        bigint auction_attempt_id PK
        bigint organization_id
        bigint award_method_code_value_id
        numeric_6_3 floor_rate
        bigint item_class_code_value_id
        integer roster_size
        integer submission_count
        numeric_9_4 bid_base_rate
        numeric_9_4 day_floor_bid_rate
        numeric_9_4 awarded_bid_rate
        varchar_16 result
        bigint winner_supplier_party_id
        text supplier_label
    }
    firm_value_comparison {
        bigint comparison_build_id PK, FK
        bigint supplier_party_id PK
        date opened_month_kst PK
        integer compared_bid_count
        integer actual_award_count
        integer replay_award_count
        numeric_18_12 expected_award_count
    }
    firm_value_comparison_build {
        bigint comparison_build_id PK
        date from_month_kst
        date through_month_kst
        text model_version
        timestamptz computed_at
        timestamptz published_at
        integer row_count
    }
    learned_pick_model {
        bigint build_id PK, FK
        date award_month_kst
        bytea weights
        varchar_16 weights_format
        char_64 model_sha256
        varchar_24 trained_by
        char_64 research_freeze_sha256
        varchar_32 research_code_hash
        date train_from_month_kst
        date train_to_month_kst
        date validation_month_kst
        numeric_10_6 validation_b0_ratio
        numeric_5_4 lambda_value
        integer chosen_step
        integer train_unit_count
        integer past_round_count
        integer memory_window_months
        integer memory_minimum_rounds
        varchar_32 torch_version
        integer torch_seed
        bigint numpy_seed
    }
    learned_pick_value {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        bigint auction_attempt_id PK
        bigint auction_revision_id
        integer multiple_ten_thousandths
        numeric_12_6 expected_position_wins
        integer memory_round_count
        bigint model_build_id FK
        smallint_array ticket_multiples
        bigint computed_in_build_id
    }
    learned_pick_value_firm {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        varchar_24 outcome
    }
    open_auction_snapshot {
        bigint build_id FK, UK
        bigint open_auction_snapshot_id PK
        bigint auction_attempt_id FK, UK
        timestamptz observed_at UK
        bigint observation_id FK
        bigint organization_id FK
        integer bid_count
        timestamptz source_last_changed_at
        timestamptz closes_at
        timestamptz opens_at
        timestamptz announced_at
        numeric_18_2 base_amount
        char_3 currency
        bigint item_code_value_id FK
        text item_label
        bigint source_status_code_value_id FK
        text source_status_label
        numeric_6_3 floor_rate
        text title
        text display_bid_no
        bigint solo_bid_method_code_value_id FK
        bigint announcement_change_kind_code_value_id FK
        bigint region_sido_code_value_id FK
        bigint region_sigungu_code_value_id FK
        text organization_label
        bigint terms_revision_id FK
        timestamptz first_visible_at
    }
    open_auction_snapshot_item {
        bigint open_auction_snapshot_id PK, FK
        bigint item_code_value_id PK, FK
    }
    open_auction_snapshot_item_reading {
        bigint open_auction_snapshot_id PK, FK
        bigint item_code_value_id PK, FK
        varchar_16 source
        varchar_8 certainty
        text word
    }
    org_round_summary {
        bigint build_id PK, FK
        bigint auction_attempt_id PK, FK
        bigint auction_revision_id FK
        bigint organization_id FK
        text item_label
        timestamptz announced_at
        timestamptz opened_at
        numeric_6_3 floor_rate
        bigint award_method_code_value_id FK
        numeric_18_2 base_amount
        numeric_18_2 planned_amount
        char_3 currency
        numeric_15_3 awarded_assessment_rate
        numeric_15_3 runner_up_assessment_rate
        numeric_18_2 day_floor_amount
        numeric_9_4 day_floor_bid_rate
        numeric_9_4 awarded_bid_rate
        integer list_count
        bigint region_sido_code_value_id FK
        bigint region_sigungu_code_value_id FK
        integer below_day_floor_count
        integer withdrawn_count
        integer withdrawal_cohort_age_days
        bigint winner_supplier_party_id FK
        bigint supersedes_attempt_id FK
        varchar_16 lineage_status
        date opened_month_kst
        varchar_32 quarantine_reason
        timestamptz result_visible_at
    }
    org_round_summary_item {
        bigint build_id PK, FK
        bigint auction_attempt_id PK, FK
        bigint item_code_value_id PK, FK
    }
    org_round_summary_item_reading {
        bigint build_id PK, FK
        bigint auction_attempt_id PK, FK
        bigint item_code_value_id PK, FK
        varchar_16 source
        varchar_8 certainty
        text word
    }
    value_model_score {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        date award_month_kst PK
        varchar_8 model_id PK
        varchar_48 model_version
        varchar_16 source PK
        varchar_24 outcome
        integer auction_count
        numeric_12_6 expected_wins
        integer replay_wins
        numeric_20_2 expected_amount
        numeric_20_2 replay_amount
        numeric_12_6 actual_expected_wins
        integer actual_replay_wins
        numeric_20_2 actual_expected_amount
        numeric_20_2 actual_replay_amount
        numeric_12_6 wins_difference_low
        numeric_12_6 wins_difference_high
        numeric_20_2 amount_difference_low
        numeric_20_2 amount_difference_high
        bigint computed_in_build_id
        uuid source_release_id
        uuid publication_id
        varchar_32 calc_version
        timestamptz computed_at
    }
    value_model_score_round {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        bigint auction_attempt_id PK
        bigint auction_revision_id
        date award_month_kst
        varchar_8 model_id PK
        integer multiple_ten_thousandths
        boolean replay_awarded
        boolean in_sample
        smallint_array ticket_multiples
        bigint computed_in_build_id
        uuid source_release_id
        uuid publication_id
        varchar_32 calc_version
        timestamptz computed_at
    }
    value_model_score_target {
        bigint build_id PK, FK
        bigint supplier_party_id PK
        bigint computed_in_build_id
        date from_month_kst
        date to_month_kst
        numeric_10_3 read_seconds
        numeric_10_3 compute_seconds
        uuid source_release_id
        uuid publication_id
        varchar_32 calc_version
        timestamptz computed_at
    }
    win_rate_distribution_monthly {
        bigint build_id FK, UK
        bigint win_rate_distribution_id PK
        varchar_16 scope UK
        bigint region_code_value_id FK, UK
        bigint organization_id FK, UK
        numeric_6_3 floor_rate UK
        bigint award_method_code_value_id FK, UK
        date month_kst UK
        numeric_15_3 bin_lower UK
        numeric_15_3 bin_width
        bigint attempt_count
    }
    build ||--o{ build_coverage : "build_id"
    build ||--o{ build_exclusion_month : "build_id"
    build ||--o{ build_item_words : "build_id"
    build ||--o{ build_stale_auction : "build_id"
    build ||--o{ build_vocabulary_gap : "build_id"
    build ||--o{ eligibility_area_period_summary : "build_id"
    build ||--o{ eligibility_round : "build_id"
    build ||--o{ firm_period_summary : "build_id"
    build ||--o{ firm_round_entry : "build_id"
    build ||--o{ learned_pick_model : "build_id"
    build ||--o{ learned_pick_value : "build_id"
    build ||--o{ learned_pick_value : "model_build_id"
    build ||--o{ learned_pick_value_firm : "build_id"
    build ||--o{ open_auction_snapshot : "build_id"
    build ||--o{ org_round_summary : "build_id"
    build ||--o{ value_model_score : "build_id"
    build ||--o{ value_model_score_round : "build_id"
    build ||--o{ value_model_score_target : "build_id"
    build ||--o{ win_rate_distribution_monthly : "build_id"
    core__auction_attempt ||--o{ build_stale_auction : "auction_attempt_id"
    core__auction_attempt ||--o{ open_auction_snapshot : "auction_attempt_id"
    core__auction_attempt ||--o{ org_round_summary : "auction_attempt_id"
    core__auction_attempt ||--o{ org_round_summary : "supersedes_attempt_id"
    core__auction_revision ||--o{ build_stale_auction : "auction_revision_id"
    core__auction_revision ||--o{ open_auction_snapshot : "terms_revision_id"
    core__auction_revision ||--o{ org_round_summary : "auction_revision_id"
    core__code_value ||--o{ build_coverage : "region_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "announcement_change_kind_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "item_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "region_sido_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "region_sigungu_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "solo_bid_method_code_value_id"
    core__code_value ||--o{ open_auction_snapshot : "source_status_code_value_id"
    core__code_value ||--o{ open_auction_snapshot_item : "item_code_value_id"
    core__code_value ||--o{ open_auction_snapshot_item_reading : "item_code_value_id"
    core__code_value ||--o{ org_round_summary : "award_method_code_value_id"
    core__code_value ||--o{ org_round_summary : "region_sido_code_value_id"
    core__code_value ||--o{ org_round_summary : "region_sigungu_code_value_id"
    core__code_value ||--o{ org_round_summary_item : "item_code_value_id"
    core__code_value ||--o{ org_round_summary_item_reading : "item_code_value_id"
    core__code_value ||--o{ win_rate_distribution_monthly : "award_method_code_value_id"
    core__code_value ||--o{ win_rate_distribution_monthly : "region_code_value_id"
    core__organization ||--o{ open_auction_snapshot : "organization_id"
    core__organization ||--o{ org_round_summary : "organization_id"
    core__organization ||--o{ win_rate_distribution_monthly : "organization_id"
    core__supplier_party ||--o{ org_round_summary : "winner_supplier_party_id"
    firm_value_comparison_build ||--o{ firm_value_comparison : "comparison_build_id"
    ingest__publication ||--o{ build : "publication_id"
    ingest__raw_observation ||--o{ open_auction_snapshot : "observation_id"
    ingest__source_release ||--o{ build : "source_release_id"
    open_auction_snapshot ||--o{ open_auction_snapshot_item : "open_auction_snapshot_id"
    open_auction_snapshot ||--o{ open_auction_snapshot_item_reading : "open_auction_snapshot_id"
    org_round_summary ||--o{ org_round_summary_item : "build_id, auction_attempt_id"
    org_round_summary ||--o{ org_round_summary_item_reading : "build_id, auction_attempt_id"
```
