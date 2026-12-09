import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { FirmSearchQuery, OperatorFirmReader } from "./operator-firm-reader";
import { kstMonth } from "../domain/kst-month";
import {
  firmMarketWindowOf,
  firmSearchTermOf,
  ListOperatorRecentFirms,
  OperatorFirmNotFound,
  RecordOperatorRecentFirm,
  SearchOperatorFirms,
} from "./operator-firms";
import type { OperatorRecentFirmRecord, OperatorRecentFirmStore } from "./operator-recent-firm-store";

const runner = new EffectRunner();
const clock = fixedClock(Temporal.Instant.from("2026-12-05T03:00:00Z"));

describe("운영자 업체 검색어 해석", () => {
  test("하이픈과 공백을 걷고 숫자만 남으면 사업자번호 앞부분으로 본다", () => {
    expect(firmSearchTermOf("900-00-00016")).toEqual({ kind: "business-number", digits: "9000000016" });
    expect(firmSearchTermOf(" 900 00 ")).toEqual({ kind: "business-number", digits: "90000" });
  });

  test("숫자가 세 자리 미만이거나 열 자리를 넘으면 후보가 뜻이 없어 묻지 않는다", () => {
    expect(firmSearchTermOf("90")).toBeNull();
    expect(firmSearchTermOf("90000000161")).toBeNull();
  });

  test("숫자가 아닌 글자가 섞이면 업체명 일부로 보고 한 글자는 묻지 않는다", () => {
    expect(firmSearchTermOf(" 가나 식품 ")).toEqual({ kind: "name", text: "가나 식품" });
    expect(firmSearchTermOf("1946푸드")).toEqual({ kind: "name", text: "1946푸드" });
    expect(firmSearchTermOf("가")).toBeNull();
  });
});

describe("운영자 업체 검색 use case", () => {
  test("이름은 1년 안 명단에서 찾고 후보는 스무 곳까지 묻는다", async () => {
    const asked: FirmSearchQuery[] = [];
    const reader: OperatorFirmReader = {
      search: async (query) => { asked.push(query); return []; },
      read: async () => null,
      identify: async () => null,
    };
    await runner.run(new SearchOperatorFirms(reader, clock).execute({ q: "가나식품" }));
    expect(asked).toEqual([{ term: { kind: "name", text: "가나식품" }, labelSince: Temporal.Instant.from("2025-12-05T03:00:00Z"), limit: 20 }]);
  });

  test("둘러보기 창은 이번 달 맞춤과 같은 석 달의 하한 90 공고다", () => {
    const window = firmMarketWindowOf({ fromMonth: kstMonth("2026-09"), throughMonth: kstMonth("2026-11"), currentMonth: kstMonth("2026-12") });
    expect(window.floorRate).toBe<string>("90.000");
    expect(window.openedFrom.toString()).toBe("2026-08-31T15:00:00Z");
    expect(window.openedBefore.toString()).toBe("2026-11-30T15:00:00Z");
  });

  test("해석되지 않는 검색어는 저장소를 묻지 않고 빈 후보로 답한다", async () => {
    const reader: OperatorFirmReader = {
      search: async () => { throw new Error("묻지 않아야 한다"); },
      read: async () => null,
      identify: async () => null,
    };
    expect(await runner.run(new SearchOperatorFirms(reader, clock).execute({ q: "12" }))).toEqual([]);
  });
});

function store(options: { readonly exists: boolean; readonly listed?: readonly OperatorRecentFirmRecord[] }) {
  const recorded: Parameters<OperatorRecentFirmStore["record"]>[0][] = [];
  const subject: OperatorRecentFirmStore = {
    list: async () => options.listed ?? [],
    record: async (input) => {
      recorded.push(input);
      return options.exists ? "recorded" : "firm-not-found";
    },
  };
  return { subject, recorded };
}

describe("운영자 최근 본 업체 use case", () => {
  test("고른 업체를 지금 시각으로 남기고 열 개까지만 두게 한 뒤 목록을 돌려준다", async () => {
    const listed: OperatorRecentFirmRecord[] = [{
      supplierPartyId: 7n,
      supplierLabel: "가나식품",
      businessNumber: "9000000016",
      viewedAt: clock.now(),
    }];
    const { subject, recorded } = store({ exists: true, listed });
    const result = await runner.run(new RecordOperatorRecentFirm(subject, clock).execute({ principalId: 4n, supplierPartyId: 7n }));
    expect(recorded).toEqual([{ principalId: 4n, supplierPartyId: 7n, viewedAt: clock.now(), keep: 10 }]);
    expect(result).toBe(listed);
  });

  test("없는 업체를 남기려 하면 업체 없음으로 닫는다", async () => {
    const { subject } = store({ exists: false });
    const failure = await runner.run(new RecordOperatorRecentFirm(subject, clock).execute({ principalId: 4n, supplierPartyId: 999n }))
      .then(() => null, (error: unknown) => error);
    expect(failure).toBeInstanceOf(OperatorFirmNotFound);
  });

  test("목록은 운영자 계정마다 열 개까지 읽는다", async () => {
    const limits: number[] = [];
    const subject: OperatorRecentFirmStore = {
      list: async (_principalId, limit) => { limits.push(limit); return []; },
      record: async () => "recorded",
    };
    await runner.run(new ListOperatorRecentFirms(subject).execute({ principalId: 4n }));
    expect(limits).toEqual([10]);
  });
});
