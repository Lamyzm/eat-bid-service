/**
 * @module 책임: 품목으로 거르고 세는 SQL이 볼 품목 줄(eaT 품목 다리표만, 또는 읽어 낸 품목까지)을 고르고, 읽어 낸 품목을 줄에 붙이는 조각과 그 JSON을
 * record로 옮기는 변환을 소유한다(ADR 0138).
 *
 * 목록·요약·칩 수·분석이 이 조각 하나를 쓴다. 자리마다 읽기 표를 따로 붙이면 한 곳만 빠졌을 때 칩의 수와 그 칩을 누른 목록의 수가 갈린다.
 */
import { AUCTION_ITEM_ATOMS, CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { textArrayLiteral } from "../../../../../../platform/database/sql-values";
import type { ItemReadingItemRecord, ItemReadingRecord } from "../../application/item-reading-record";

/**
 * 열린 공고 스냅샷 줄의 품목이다(`open_auction_snapshot_id`, `item_code_value_id`). 켜지 않으면 eaT 품목 다리표 그대로라 옛 요청의 SQL이 바뀌지 않는다.
 * 켜면 두 표를 이어 붙인다 — 빌더가 읽어 낸 품목에서 eaT가 이미 준 품목을 빼고 넣으므로 `(공고, 품목)`이 겹치지 않아 `union all`로 센 수가 부풀지 않는다.
 */
export function snapshotItemRows(withReadings: boolean | undefined): SQL {
  if (withReadings !== true) return sql`mart.open_auction_snapshot_item`;
  return sql`(
    select item.open_auction_snapshot_id, item.item_code_value_id from mart.open_auction_snapshot_item item
    union all
    select reading.open_auction_snapshot_id, reading.item_code_value_id from mart.open_auction_snapshot_item_reading reading)`;
}

/**
 * 회차 요약 줄의 품목이다(`build_id`, `auction_attempt_id`, `item_code_value_id`). 규칙은 위와 같다. `round`는 바깥 회차 줄의 별칭이고, 그 줄을 볼 수 있는
 * `lateral` 안에서만 쓴다.
 *
 * 켤 때는 회차 조건을 두 갈래 안에 둔다. 이어 붙인 뒤에 맞추면 planner가 두 표를 처음부터 끝까지 읽는다(읽기 계획 검사가 잡은 꼴이다).
 * 회차를 품목으로 거르기만 하는 자리는 이 묶음 대신 `roundNamesItems`를 쓴다.
 */
export function roundItemRows(withReadings: boolean | undefined, round: SQL): SQL {
  if (withReadings !== true) return sql`mart.org_round_summary_item`;
  const ofRound = (table: SQL): SQL => sql`select item.build_id, item.auction_attempt_id, item.item_code_value_id
      from ${table} item
     where item.build_id = ${round}.build_id
       and item.auction_attempt_id = ${round}.auction_attempt_id`;
  return sql`(
    ${ofRound(sql`mart.org_round_summary_item`)}
    union all
    ${ofRound(sql`mart.org_round_summary_item_reading`)})`;
}

/**
 * 고른 품목이 하나라도 붙은 회차인지 묻는 술어다. `round`는 바깥 회차 줄의 별칭이다. 코드 문자열은 다른 체계에도 있을 수 있어 체계로 닫는다(AGENTS 2·6).
 *
 * 읽어 낸 품목도 볼 때는 회차 조건과 품목 조건을 두 갈래 안에 두고, 품목 코드값은 문장에서 한 번만 찾아 배열로 견준다. 그래야 갈래마다 PK(build, 회차,
 * 품목) 한 칸만 읽는다. 이어 붙인 뒤에 회차를 맞추면 planner가 build 하나의 품목 줄을 모두 해시해 합성 197만 회차에서 2~4초가 걸렸다(ADR 0138).
 */
export function roundNamesItems(atoms: readonly string[], withReadings: boolean | undefined, round: SQL): SQL {
  const chosen = sql`scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}
       and value.code = any(${textArrayLiteral(atoms)}::text[])`;
  if (withReadings !== true) return sql`exists (
    select 1
      from mart.org_round_summary_item bridge
      join core.code_value value on value.code_value_id = bridge.item_code_value_id
      join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
     where bridge.build_id = ${round}.build_id
       and bridge.auction_attempt_id = ${round}.auction_attempt_id
       and ${chosen})`;
  const naming = (table: SQL): SQL => sql`select 1
      from ${table} bridge
     where bridge.build_id = ${round}.build_id
       and bridge.auction_attempt_id = ${round}.auction_attempt_id
       and bridge.item_code_value_id = any(array(
         select value.code_value_id
           from core.code_value value
           join core.code_scheme scheme on scheme.code_scheme_id = value.code_scheme_id
          where ${chosen}))`;
  return sql`exists (
    ${naming(sql`mart.org_round_summary_item`)}
    union all
    ${naming(sql`mart.org_round_summary_item_reading`)})`;
}

/**
 * 이 회차에 품목 줄이 하나도 없다는 술어다. `품목 미확인`의 정의가 여기 한 곳에만 있다. 읽어 낸 품목도 보는 요청이면 그것도 없는 회차다.
 *
 * 두 표를 `not exists` 하나 안에서 이어 붙인다. 표마다 `not exists`를 따로 두면 품목 조건과 `or`로 묶일 때 planner가 두 표를 build째 해시한다.
 */
export function roundHasNoItem(withReadings: boolean | undefined, round: SQL): SQL {
  const itemsOf = (table: SQL): SQL => sql`select 1 from ${table} bridge
     where bridge.build_id = ${round}.build_id
       and bridge.auction_attempt_id = ${round}.auction_attempt_id`;
  const eatItems = itemsOf(sql`mart.org_round_summary_item`);
  if (withReadings !== true) return sql`not exists (
    ${eatItems})`;
  return sql`not exists (
    ${eatItems}
    union all
    ${itemsOf(sql`mart.org_round_summary_item_reading`)})`;
}

/**
 * 읽기 줄들을 JSON 하나로 접는 식이다. `from`에 `reading`(읽기 줄)과 `item`(품목 코드값)이 있어야 한다. 한 공고의 품목은 한 칸에서만 오므로(빌더 규칙)
 * `min`은 고르는 것이지 섞는 것이 아니다. 품목 순서는 어휘가 정하므로 여기서 정렬하지 않는다.
 */
export function readItemsJson(): SQL {
  return sql`json_build_object(
    'source', min(reading.source),
    'items', json_agg(json_build_object('item', item.code, 'certainty', reading.certainty, 'word', reading.word)))`;
}

/**
 * 한 build가 글을 읽은 낱말 표의 버전이다. 줄이 없으면 null이고, 그 build는 글을 읽지 않았다. 읽어 낸 품목이 0건인 공고와 아직 읽지 않은 공고는 읽기 표만
 * 봐서는 똑같이 비어 있어, 두 상태를 나누는 근거가 이 표 하나다(ADR 0138 결정 11).
 */
export function buildItemWordsVersion(buildId: SQL): SQL {
  return sql`(select words.words_version from mart.build_item_words words where words.build_id = ${buildId})`;
}

/** 읽은 표와 읽은 품목을 한 값으로 묶는다. `itemReadingRecord`가 이 값에서 세 상태를 정한다. */
export function itemReadingJson(buildId: SQL, readItems: SQL): SQL {
  return sql`json_build_object('wordsVersion', ${buildItemWordsVersion(buildId)}, 'read', ${readItems})`;
}

/** 줄에 붙일 칸과 조인이다. 묻지 않은 요청은 조인하지 않고 null을 싣는다(`opensAtJoin`과 같은 규칙). */
function itemReadingJoin(
  { table, matched, buildId }: { readonly table: SQL; readonly matched: SQL; readonly buildId: SQL },
  wanted: boolean,
): { readonly column: SQL; readonly join: SQL } {
  if (!wanted) return { column: sql`null::json`, join: sql`` };
  return {
    column: itemReadingJson(buildId, sql`item_reading.value`),
    join: sql`left join lateral (
      select ${readItemsJson()} as value
        from ${table} reading
        join core.code_value item on item.code_value_id = reading.item_code_value_id
       where ${matched}
      having count(*) > 0
    ) item_reading on true`,
  };
}

/** 열린 공고 한 줄의 읽기다. `snapshotId`는 그 줄의 `open_auction_snapshot_id` 열이고 `buildId`는 그 줄이 든 build다. */
export function snapshotItemReadingJoin(snapshotId: SQL, buildId: SQL, wanted: boolean): { readonly column: SQL; readonly join: SQL } {
  return itemReadingJoin({
    table: sql`mart.open_auction_snapshot_item_reading`,
    matched: sql`reading.open_auction_snapshot_id = ${snapshotId}`,
    buildId,
  }, wanted);
}

/** 회차 한 줄의 읽기다. `row`는 `build_id`와 `auction_attempt_id`를 가진 CTE 이름이다. */
export function roundItemReadingJoin(row: SQL, wanted: boolean): { readonly column: SQL; readonly join: SQL } {
  return itemReadingJoin({
    table: sql`mart.org_round_summary_item_reading`,
    matched: sql`reading.build_id = ${row}.build_id and reading.auction_attempt_id = ${row}.auction_attempt_id`,
    buildId: sql`${row}.build_id`,
  }, wanted);
}

/** `itemReadingJson`이 만든 값이다. 출처·확실성의 허용값은 표의 check가 강제한다. */
export type ItemReadingJson = Readonly<{
  wordsVersion: string | null;
  read:
    | Readonly<{
      source: Extract<ItemReadingRecord, { readonly state: "read" }>["source"];
      items: readonly Readonly<{ item: string; certainty: ItemReadingItemRecord["certainty"]; word: string }>[];
    }>
    | null;
}>;

/**
 * 세 상태를 정하고 품목을 어휘 순서로 세운다. 값이 아예 없으면 그 공고가 어느 build에도 없는 것이라 `not-read`다. 어휘 밖 코드는 원자인 척 내보내지 않고
 * 빼며, 남는 품목이 없으면 `none`이다.
 */
export function itemReadingRecord(value: ItemReadingJson | null): ItemReadingRecord {
  if (value === null || value.wordsVersion === null) return { state: "not-read" };
  const { wordsVersion, read } = value;
  const items = read === null ? [] : AUCTION_ITEM_ATOMS.flatMap((atom) =>
    read.items.filter((entry) => entry.item === atom).map((entry) => ({ item: atom, certainty: entry.certainty, word: entry.word })));
  return read === null || items.length === 0
    ? { state: "none", wordsVersion }
    : { state: "read", source: read.source, wordsVersion, items };
}
