import { describe, expect, test } from "bun:test";
import { ITEM_READING_CERTAINTIES, ITEM_READING_SOURCES } from "@eatbid/contracts";
import {
  ITEM_READING_CERTAINTIES as STORED_CERTAINTIES,
  ITEM_READING_SOURCES as STORED_SOURCES,
} from "@eatbid/db";

import { itemReadingRecord, type ItemReadingJson } from "./item-reading-sql";

type ReadItemsJson = NonNullable<ItemReadingJson["read"]>;
const json = (items: ReadItemsJson["items"]): ItemReadingJson => ({ wordsVersion: "item-words-1", read: { source: "title", items } });

describe("읽어 낸 품목의 DB 값 변환", () => {
  // `packages/db`는 계약에 기대지 않아 같은 목록을 따로 둔다. 한쪽만 늘면 DB가 받아들인 값을 응답 schema가 거부해 조회가 통째로 실패한다.
  test("DB가 받는 출처·확실성은 공개 계약의 어휘와 같다", () => {
    expect([...STORED_SOURCES]).toEqual([...ITEM_READING_SOURCES]);
    expect([...STORED_CERTAINTIES]).toEqual([...ITEM_READING_CERTAINTIES]);
  });

  test("품목을 어휘 순서로 세우고 읽은 낱말과 확실성을 그대로 둔다", () => {
    expect(itemReadingRecord(json([
      { item: "김치류", certainty: "named", word: "김치" },
      { item: "육류", certainty: "named", word: "축산물" },
    ]))).toEqual({
      state: "read",
      source: "title",
      wordsVersion: "item-words-1",
      items: [{ item: "육류", certainty: "named", word: "축산물" }, { item: "김치류", certainty: "named", word: "김치" }],
    });
  });

  test("어휘 밖 코드는 품목으로 내보내지 않고, 남는 품목이 없으면 품목이 없는 것이다", () => {
    expect(itemReadingRecord(json([{ item: "빵류", certainty: "named", word: "빵" }]))).toEqual({ state: "none", wordsVersion: "item-words-1" });
  });

  // 둘을 합치면 새 build 전의 모든 공고를 화면이 품목 미상이라고 말한다.
  test("글을 읽었지만 품목이 없는 공고와 글을 읽지 않은 build의 공고를 다른 상태로 답한다", () => {
    expect(itemReadingRecord({ wordsVersion: "item-words-1", read: null })).toEqual({ state: "none", wordsVersion: "item-words-1" });
    expect(itemReadingRecord({ wordsVersion: null, read: null })).toEqual({ state: "not-read" });
    expect(itemReadingRecord(null)).toEqual({ state: "not-read" });
  });
});
