/**
 * @module 책임: 읽어 낸 품목 record와 그 품목으로 센 응답의 build 계보를 공개 wire 꼴로 옮기는 한 규칙을 소유한다 — 목록·요약·공고 하나·분석 presenter가
 * 함께 쓴다(ADR 0138).
 */
import type { ItemReadBuildLineage, ItemReading } from "@eatbid/contracts";

import { martBuildLineageWire } from "../../../../../../platform/http/wire";
import type { MartBuildLineage } from "../../../../application/mart-build-lineage";
import type { ItemReadingRecord } from "../../application/item-reading-record";

/** 칸을 이름으로 적는다. record에 칸이 늘어도 strict wire로 새지 않게 하려는 것이다. */
export function itemReadingWire(record: ItemReadingRecord): ItemReading {
  if (record.state === "not-read") return { state: "not-read" };
  if (record.state === "none") return { state: "none", wordsVersion: record.wordsVersion };
  return {
    state: "read",
    source: record.source,
    wordsVersion: record.wordsVersion,
    items: record.items.map(({ item, certainty, word }) => ({ item, certainty, word })),
  };
}

/** 읽은 표의 버전은 reader가 물은 조회에서만 채운다. 묻지 않은 응답과 활성 build가 없는 응답은 옛 꼴 그대로다(응답 key 호환). */
export function itemReadBuildLineageWire(lineage: MartBuildLineage | null): ItemReadBuildLineage {
  return {
    ...martBuildLineageWire(lineage),
    ...(lineage?.itemWordsVersion === undefined ? {} : { itemWordsVersion: lineage.itemWordsVersion }),
  };
}
