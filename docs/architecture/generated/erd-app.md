<!-- 생성물이다. 직접 편집하지 않고 `pnpm architecture:erd:write`로 다시 만든다. 원천: packages/db/drizzle/20270102110848_firm_record_link/snapshot.json -->
# `app` 스키마 ERD

Drizzle 마이그레이션 `20270102110848_firm_record_link`의 snapshot에서 만든 표·컬럼·외래키 그림이다. 표 53개.
다른 스키마의 표는 관계선에만 `schema__table`로 나타난다. 의미와 불변식은
[domain-and-data.md](../domain-and-data.md)와 [수집 쓰기 지도](../ingestion-write-map.md)가 설명한다.

```mermaid
erDiagram
    account_business_slot_change {
        bigint account_business_slot_change_id PK
        bigint workspace_id FK
        integer slots
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    account_pass {
        bigint account_pass_id PK
        bigint workspace_id FK
        timestamptz starts_at
        timestamptz ends_at
        varchar_16 reason
        text payer_name
        text memo
        uuid request_id
        bigint created_by_principal_id FK
        timestamptz created_at
        timestamptz canceled_at
        bigint canceled_by_principal_id FK
    }
    account_pass_event {
        bigint account_pass_event_id PK
        bigint account_pass_id FK
        bigint workspace_id FK
        varchar_16 kind
        timestamptz occurred_at
        bigint actor_principal_id FK
        varchar_16 reason
        text payer_name
        text memo
        timestamptz previous_ends_at
        timestamptz next_ends_at
        uuid request_id
    }
    account_seat {
        bigint account_seat_id PK
        bigint workspace_id FK
        bigint region_code_value_id FK
        bigint item_code_value_id FK
        timestamptz added_at
        bigint added_by_principal_id FK
        timestamptz removed_at
        bigint removed_by_principal_id FK
    }
    auction_amount_assignment {
        bigint auction_amount_assignment_id PK
        bigint auction_attempt_id
        bigint workspace_id FK
        bigint market_seat_id FK
        varchar_16 kind
        bigint basis_observation_id
        varchar_32 rule_version
        bigint_array candidate_market_seat_ids
        timestamptz recorded_at
        timestamptz superseded_at
        bigint actor_principal_id FK
        text reason
    }
    auth_account {
        text id PK
        text accountId
        text providerId
        text userId FK
        text accessToken
        text refreshToken
        text idToken
        timestamptz accessTokenExpiresAt
        timestamptz refreshTokenExpiresAt
        text scope
        text password
        timestamptz createdAt
        timestamptz updatedAt
    }
    auth_rate_limit {
        text id PK
        text key
        integer count
        bigint lastRequest
    }
    auth_session {
        text id PK
        timestamptz expiresAt
        text token
        timestamptz createdAt
        timestamptz updatedAt
        text ipAddress
        text userAgent
        text userId FK
        boolean readOnly
    }
    auth_user {
        text id PK
        text name
        text email
        boolean emailVerified
        text image
        timestamptz createdAt
        timestamptz updatedAt
    }
    auth_verification {
        text id PK
        text identifier
        text value
        timestamptz expiresAt
        timestamptz createdAt
        timestamptz updatedAt
    }
    bid_display_record {
        bigint bid_display_record_id PK
        bigint workspace_id FK, UK
        bigint auction_attempt_id UK
        bigint supplier_party_id UK
        varchar_32 method UK
        varchar_32 method_version UK
        numeric_6_3 floor_rate UK
        numeric_8_4 first_base_relative_rate UK
        numeric_8_4 second_base_relative_rate UK
        numeric_8_4 single_base_relative_rate UK
        varchar_32 basis_period
        timestamptz basis_observed_through
        integer basis_count
        timestamptz first_served_at
        timestamptz last_served_at
        integer served_count
    }
    business_eat_observation {
        bigint business_eat_observation_id PK
        bigint workspace_id FK
        bigint registered_business_id FK, UK
        bigint auction_attempt_id UK
        boolean bid_able UK
        text bid_limit_reason UK
        numeric_18_2 submitted_amount UK
        timestamptz first_observed_at
        timestamptz last_observed_at
        integer observed_count
    }
    business_number_link {
        bigint business_number_link_id PK
        char_10 business_number
        bigint workspace_id FK
        timestamptz decided_at
        bigint decided_by_principal_id FK
        text cause
        timestamptz cancelled_at
        bigint cancelled_by_principal_id FK
    }
    firm_record_link {
        bigint firm_record_link_id PK
        bigint supplier_party_id
        text token UK
        timestamptz expires_at
        timestamptz created_at
        bigint created_by_principal_id FK
        timestamptz revoked_at
        bigint revoked_by_principal_id FK
    }
    firm_search_usage {
        bigint principal_id PK, FK
        date day_kst PK
        integer count
    }
    identity_subject {
        bigint identity_subject_id PK
        bigint principal_id FK
        varchar_64 provider UK
        text issuer UK
        text subject UK
        timestamptz created_at
    }
    learned_pick_designation {
        bigint learned_pick_designation_id PK
        bigint workspace_id FK
        bigint supplier_party_id
        timestamptz designated_at
        bigint designated_by_principal_id FK
        text cause
        timestamptz ended_at
        bigint ended_by_principal_id FK
        bigint ended_by_business_number_link_id FK
    }
    learned_pick_enablement {
        bigint learned_pick_enablement_id PK
        bigint workspace_id FK
        bigint supplier_party_id
        timestamptz enabled_at
        bigint enabled_by_principal_id FK
        timestamptz disabled_at
        bigint disabled_by_principal_id FK
    }
    market_seat {
        bigint market_seat_id PK
        bigint workspace_id FK
        bigint region_code_value_id FK
        bigint item_code_value_id FK
        varchar_16 state
        timestamptz starts_at
        timestamptz ends_at
        timestamptz priority_started_at
        timestamptz created_at
    }
    market_seat_event {
        bigint market_seat_event_id PK
        bigint market_seat_id FK
        varchar_16 kind
        timestamptz occurred_at
        bigint actor_principal_id FK
        varchar_32 reason_code
        text memo
        timestamptz previous_ends_at
        timestamptz next_ends_at
    }
    operator_call {
        bigint operator_call_id PK
        bigint supplier_party_id
        bigint principal_id FK
        timestamptz started_at
        varchar_24 phone_source
        timestamptz ended_at
        varchar_24 result
        varchar_24_array difficulties
        bigint operator_note_id FK
    }
    operator_call_list_entry {
        bigint supplier_party_id PK
        integer position
        bigint added_by_principal_id FK
        timestamptz added_at
    }
    operator_call_script_change {
        bigint operator_call_script_change_id PK
        jsonb script
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    operator_contact_setting {
        boolean singleton PK
        text phone_number
        text bank_name
        text bank_account_number
        text bank_account_holder
        timestamptz updated_at
        bigint updated_by_principal_id FK
    }
    operator_event {
        bigint operator_event_id PK
        bigint workspace_id FK
        varchar_32 kind
        timestamptz occurred_at
        char_3 business_number_prefix
        text eat_firm_name
        bigint_array same_number_workspace_ids
        timestamptz account_pass_ends_at
        integer active_business_count
        integer business_slots
    }
    operator_firm_hold {
        bigint supplier_party_id PK
        bigint principal_id FK
        timestamptz held_at
    }
    operator_firm_list_rule_change {
        bigint operator_firm_list_rule_change_id PK
        integer minimum_bid_count
        numeric_6_1 minimum_average_award_count
        numeric_7_6 award_share_below
        integer active_within_days
        numeric_6_4 high_bid_floor_multiplier
        numeric_7_6 single_seat_share
        numeric_7_6 recommendable_share_below
        bigint_array excluded_area_code_value_ids
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    operator_firm_phone {
        bigint supplier_party_id PK
        text phone_number
        varchar_24 source
        text source_text
        date confirmed_on
        timestamptz updated_at
        bigint updated_by_principal_id FK
    }
    operator_firm_phone_source {
        bigint supplier_party_id PK
        varchar_24 source PK
        text source_text
        text phone_number
        varchar_16 cleared_reason
        date confirmed_on
        timestamptz chosen_at
        bigint saved_by_principal_id FK
        timestamptz updated_at
    }
    operator_follow_up_change {
        bigint operator_follow_up_change_id PK
        bigint workspace_id FK
        bigint supplier_party_id
        date next_contact_on
        bigint operator_note_id FK
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    operator_grant {
        bigint operator_grant_id PK
        bigint principal_id FK
        timestamptz granted_at
        bigint granted_by_principal_id FK
        timestamptz revoked_at
        text reason
    }
    operator_note {
        bigint operator_note_id PK
        bigint workspace_id FK
        bigint supplier_party_id
        varchar_16 channel
        text body
        bigint written_by_principal_id FK
        timestamptz written_at
        uuid request_id
        timestamptz retracted_at
        bigint retracted_by_principal_id FK
    }
    operator_recent_firm {
        bigint principal_id PK, FK
        bigint supplier_party_id PK
        timestamptz viewed_at
    }
    principal {
        bigint principal_id PK
        timestamptz created_at
    }
    principal_default_workspace {
        bigint principal_id PK, FK
        bigint workspace_id FK
        timestamptz initialized_at
    }
    registered_business {
        bigint registered_business_id PK
        bigint workspace_id FK
        char_10 business_number
        bigint registered_by_principal_id FK
        timestamptz registered_at
        timestamptz revoked_at
        bigint revoked_by_principal_id FK
    }
    registered_business_area_change {
        bigint registered_business_area_change_id PK
        bigint registered_business_id FK
        bigint_array added_code_value_ids
        bigint_array removed_code_value_ids
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    registered_business_eligibility_area {
        bigint registered_business_id PK, FK
        bigint eligibility_area_code_value_id PK
        bigint set_by_principal_id FK
        timestamptz set_at
    }
    registered_business_location {
        bigint registered_business_id PK, FK
        text address_text
        timestamptz updated_at
        bigint updated_by_principal_id FK
    }
    result_seen_cursor {
        bigint workspace_id PK, FK
        bigint principal_id PK, FK
        timestamptz seen_through
        timestamptz updated_at
    }
    sales_decline_change {
        bigint sales_decline_change_id PK
        bigint supplier_party_id
        boolean declined
        text reason
        bigint changed_by_principal_id FK
        timestamptz changed_at
    }
    seat_business_claim {
        bigint seat_business_claim_id PK
        bigint workspace_id FK
        char_10 business_number
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
    }
    terms_consent {
        bigint principal_id PK, FK
        date terms_effective_date PK
        timestamptz consented_at
    }
    value_check_target {
        bigint value_check_target_id PK
        char_10 business_number
        bigint supplier_party_id
        text reason
        timestamptz added_at
        bigint added_by_principal_id FK
        timestamptz removed_at
        bigint removed_by_principal_id FK
        smallint period_months
    }
    value_split_assignment {
        bigint value_split_assignment_id PK
        bigint workspace_id FK, UK
        bigint registered_business_id FK, UK
        char_10 business_number UK
        bigint auction_attempt_id UK
        numeric_18_2 base_amount UK
        integer assignment_sequence UK
        integer ordering_bid_count
        numeric_6_3 floor_rate
        integer multiple_ten_thousandths
        numeric_18_2 amount UK
        varchar_16 reason
        varchar_32 method
        varchar_32 method_version
        varchar_32 basis_period
        timestamptz basis_observed_through
        integer basis_count
        bigint basis_supplier_party_id
        numeric_9_8 expected_win_ratio
        integer first_multiple_ten_thousandths
        numeric_9_8 first_expected_win_ratio
        integer expected_round_count
        varchar_32 rule_version
        timestamptz assigned_at
    }
    workspace {
        bigint workspace_id PK
        text name
        varchar_16 kind
        text operator_name
        timestamptz created_at
        timestamptz new_customer_dismissed_at
        bigint new_customer_dismissed_by_principal_id FK
    }
    workspace_contact_phone {
        bigint workspace_id PK, FK
        text phone_number
        text contact_name
        timestamptz updated_at
        bigint updated_by_principal_id FK
    }
    workspace_filter_combination {
        bigint filter_combination_id PK
        bigint workspace_id FK
        text name
        bigint sido_code_value_id FK
        boolean region_unknown_included
        numeric_18_2 base_amount_min
        numeric_18_2 base_amount_max
        timestamptz created_at
        bigint created_by_principal_id FK
    }
    workspace_filter_combination_item {
        bigint filter_combination_id PK, FK
        bigint item_code_value_id PK, FK
    }
    workspace_filter_combination_sigungu {
        bigint filter_combination_id PK, FK
        bigint code_value_id PK, FK
    }
    workspace_membership {
        bigint workspace_id PK, FK
        bigint principal_id PK, FK
        varchar_32 role
        timestamptz created_at
    }
    workspace_region_preference {
        bigint workspace_id PK, FK
        timestamptz confirmed_at
        bigint confirmed_by_principal_id FK
    }
    workspace_region_preference_area {
        bigint workspace_id PK, FK
        bigint code_value_id PK, FK
    }
    account_pass ||--o{ account_pass_event : "account_pass_id"
    auth_user ||--o{ auth_account : "userId"
    auth_user ||--o{ auth_session : "userId"
    business_number_link ||--o{ learned_pick_designation : "ended_by_business_number_link_id"
    core__code_value ||--o{ account_seat : "item_code_value_id"
    core__code_value ||--o{ account_seat : "region_code_value_id"
    core__code_value ||--o{ market_seat : "item_code_value_id"
    core__code_value ||--o{ market_seat : "region_code_value_id"
    core__code_value ||--o{ workspace_filter_combination : "sido_code_value_id"
    core__code_value ||--o{ workspace_filter_combination_item : "item_code_value_id"
    core__code_value ||--o{ workspace_filter_combination_sigungu : "code_value_id"
    core__code_value ||--o{ workspace_region_preference_area : "code_value_id"
    market_seat ||--o{ auction_amount_assignment : "market_seat_id"
    market_seat ||--o{ market_seat_event : "market_seat_id"
    operator_note ||--o{ operator_call : "operator_note_id"
    operator_note ||--o{ operator_follow_up_change : "operator_note_id"
    principal ||--o{ account_business_slot_change : "changed_by_principal_id"
    principal ||--o{ account_pass : "canceled_by_principal_id"
    principal ||--o{ account_pass : "created_by_principal_id"
    principal ||--o{ account_pass_event : "actor_principal_id"
    principal ||--o{ account_seat : "added_by_principal_id"
    principal ||--o{ account_seat : "removed_by_principal_id"
    principal ||--o{ auction_amount_assignment : "actor_principal_id"
    principal ||--o{ business_number_link : "cancelled_by_principal_id"
    principal ||--o{ business_number_link : "decided_by_principal_id"
    principal ||--o{ firm_record_link : "created_by_principal_id"
    principal ||--o{ firm_record_link : "revoked_by_principal_id"
    principal ||--o{ firm_search_usage : "principal_id"
    principal ||--o{ identity_subject : "principal_id"
    principal ||--o{ learned_pick_designation : "designated_by_principal_id"
    principal ||--o{ learned_pick_designation : "ended_by_principal_id"
    principal ||--o{ learned_pick_enablement : "disabled_by_principal_id"
    principal ||--o{ learned_pick_enablement : "enabled_by_principal_id"
    principal ||--o{ market_seat_event : "actor_principal_id"
    principal ||--o{ operator_call : "principal_id"
    principal ||--o{ operator_call_list_entry : "added_by_principal_id"
    principal ||--o{ operator_call_script_change : "changed_by_principal_id"
    principal ||--o{ operator_contact_setting : "updated_by_principal_id"
    principal ||--o{ operator_firm_hold : "principal_id"
    principal ||--o{ operator_firm_list_rule_change : "changed_by_principal_id"
    principal ||--o{ operator_firm_phone : "updated_by_principal_id"
    principal ||--o{ operator_firm_phone_source : "saved_by_principal_id"
    principal ||--o{ operator_follow_up_change : "changed_by_principal_id"
    principal ||--o{ operator_grant : "granted_by_principal_id"
    principal ||--o{ operator_grant : "principal_id"
    principal ||--o{ operator_note : "retracted_by_principal_id"
    principal ||--o{ operator_note : "written_by_principal_id"
    principal ||--o{ operator_recent_firm : "principal_id"
    principal ||--o{ principal_default_workspace : "principal_id"
    principal ||--o{ registered_business : "registered_by_principal_id"
    principal ||--o{ registered_business : "revoked_by_principal_id"
    principal ||--o{ registered_business_area_change : "changed_by_principal_id"
    principal ||--o{ registered_business_eligibility_area : "set_by_principal_id"
    principal ||--o{ registered_business_location : "updated_by_principal_id"
    principal ||--o{ sales_decline_change : "changed_by_principal_id"
    principal ||--o{ terms_consent : "principal_id"
    principal ||--o{ value_check_target : "added_by_principal_id"
    principal ||--o{ value_check_target : "removed_by_principal_id"
    principal ||--o{ workspace : "new_customer_dismissed_by_principal_id"
    principal ||--o{ workspace_contact_phone : "updated_by_principal_id"
    principal ||--o{ workspace_filter_combination : "created_by_principal_id"
    principal ||--o{ workspace_membership : "principal_id"
    principal ||--o{ workspace_region_preference : "confirmed_by_principal_id"
    registered_business ||--o{ business_eat_observation : "registered_business_id"
    registered_business ||--o{ registered_business_area_change : "registered_business_id"
    registered_business ||--o{ registered_business_eligibility_area : "registered_business_id"
    registered_business ||--o{ registered_business_location : "registered_business_id"
    registered_business ||--o{ value_split_assignment : "registered_business_id"
    workspace ||--o{ account_business_slot_change : "workspace_id"
    workspace ||--o{ account_pass : "workspace_id"
    workspace ||--o{ account_pass_event : "workspace_id"
    workspace ||--o{ account_seat : "workspace_id"
    workspace ||--o{ auction_amount_assignment : "workspace_id"
    workspace ||--o{ bid_display_record : "workspace_id"
    workspace ||--o{ business_eat_observation : "workspace_id"
    workspace ||--o{ business_number_link : "workspace_id"
    workspace ||--o{ learned_pick_designation : "workspace_id"
    workspace ||--o{ learned_pick_enablement : "workspace_id"
    workspace ||--o{ market_seat : "workspace_id"
    workspace ||--o{ operator_event : "workspace_id"
    workspace ||--o{ operator_follow_up_change : "workspace_id"
    workspace ||--o{ operator_note : "workspace_id"
    workspace ||--o{ principal_default_workspace : "workspace_id"
    workspace ||--o{ registered_business : "workspace_id"
    workspace ||--o{ seat_business_claim : "workspace_id"
    workspace ||--o{ value_split_assignment : "workspace_id"
    workspace ||--o{ workspace_contact_phone : "workspace_id"
    workspace ||--o{ workspace_filter_combination : "workspace_id"
    workspace ||--o{ workspace_membership : "workspace_id"
    workspace ||--o{ workspace_region_preference : "workspace_id"
    workspace_filter_combination ||--o{ workspace_filter_combination_item : "filter_combination_id"
    workspace_filter_combination ||--o{ workspace_filter_combination_sigungu : "filter_combination_id"
    workspace_membership ||--o{ result_seen_cursor : "workspace_id, principal_id"
    workspace_region_preference ||--o{ workspace_region_preference_area : "workspace_id"
```
