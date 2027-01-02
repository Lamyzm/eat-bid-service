import { describe, expect, test } from "bun:test";
import { Temporal, floorRate, canonicalDecimal } from "@eatbid/domain";
import { customerStateCopy } from "./customer-states.js";
import { businessNumberText, dayText, minutesBetween, objectParticle, percentText, timeText } from "./format.js";
import { OPERATOR_REASONS } from "./operator-reasons.js";

const today = Temporal.PlainDate.from("2026-12-09");

describe("사실을 끼운 상태 글", () => {
  test("만료 7일 전 칩은 올해 만료일을 `12-15 만료`로 쓴다", () => {
    const copy = customerStateCopy("value.pass-ending", { expiresOn: Temporal.PlainDate.from("2026-12-15"), today });
    expect(copy.title).toBe("12-15 만료");
    expect(copy.label).toBe("12-15 만료");
  });

  test("만료일이 다른 해면 연도까지 쓴다", () => {
    const copy = customerStateCopy("value.pass-ended", { expiresOn: Temporal.PlainDate.from("2025-12-01"), today });
    expect(copy.detail).toEqual(["만료일 2025-12-01"]);
  });

  test("값을 드리지 않는 공고는 학교 이름과 하한율을 한 줄씩 쓴다", () => {
    const copy = customerStateCopy("value.not-offered", { schoolName: "김해중앙초등학교", floorRate: floorRate(canonicalDecimal("88.000", 3)) });
    expect(copy.title).toBe("이 공고는 값을 드리지 않아요");
    expect(copy.detail).toEqual(["김해중앙초등학교", "하한율 88%"]);
  });

  test("읽기 실패는 받침에 맞는 조사를 고른다", () => {
    expect(customerStateCopy("block.read-failed", { subject: "명단" }).title).toBe("명단을 불러오지 못했어요");
    expect(customerStateCopy("cell.read-failed", { subject: "학교" }).title).toBe("학교를 불러오지 못했어요");
  });

  test("참조 번호가 없으면 오류 화면의 둘째 줄을 비운다", () => {
    expect(customerStateCopy("page.failed", {}).detail).toEqual([]);
    expect(customerStateCopy("page.failed", { referenceId: "a1b2" }).detail).toEqual(["참조 번호 a1b2"]);
  });

  test("조건 때문에 빈 목록은 지역과 품목을 알면 그것을 부르고, 모르면 조건이라고만 한다", () => {
    expect(customerStateCopy("block.empty.work-filtered", { scope: "경남 의령군 육류" }).title).toBe("경남 의령군 육류 공고 가운데 마감 전인 것이 없어요");
    expect(customerStateCopy("block.empty.work-filtered", {}).title).toBe("조건에 맞는 공고가 없어요");
  });

  test("사실이 없는 상태는 글만 낸다", () => {
    expect(customerStateCopy("page.not-found")).toEqual({ code: "page.not-found", title: "찾는 화면이 없어요", detail: [] });
  });

  test("등록 안 된 사업장은 사업자번호를 하이픈으로 끊어 쓴다", () => {
    expect(customerStateCopy("business.unregistered", { businessNumber: "1248100998" }).detail).toEqual(["사업자번호 124-81-00998"]);
  });
});

describe("표기 규칙", () => {
  test("받침이 없는 한글 뒤에는 `를`, 한글이 아니면 둘 다 보인다", () => {
    expect(objectParticle("공고")).toBe("를");
    expect(objectParticle("값")).toBe("을");
    expect(objectParticle("eaT")).toBe("을(를)");
  });

  test("시각은 오늘이면 시:분, 다른 날이면 날짜를 붙인다", () => {
    const at = Temporal.ZonedDateTime.from("2026-12-09T06:10[Asia/Seoul]");
    expect(timeText(at, today)).toBe("06:10");
    expect(timeText(at.add({ days: 1 }), today)).toBe("12-10 06:10");
  });

  test("하한율은 소수 끝의 0을 떼고 쓴다", () => {
    expect(percentText(floorRate(canonicalDecimal("87.745", 3)))).toBe("87.745");
    expect(percentText(floorRate(canonicalDecimal("90.0", 1)))).toBe("90");
  });

  test("열 자리가 아닌 번호는 고치지 않는다", () => {
    expect(businessNumberText("12345")).toBe("12345");
    expect(dayText(Temporal.PlainDate.from("2027-03-08"), today)).toBe("2027-03-08");
  });

  test("운영 화면의 만료일은 올해여도 연도까지 쓴다", () => {
    expect(OPERATOR_REASONS["pass.ended"].detail?.({ expiresOn: Temporal.PlainDate.from("2026-12-01") })).toEqual(["만료일 2026-12-01"]);
  });

  test("계산식 값의 세 갈래를 운영자 글로 가른다", () => {
    const detail = OPERATOR_REASONS["value.formula"].detail!;
    expect(detail({ cause: "not-learned-firm" })).toEqual(["학습 업체가 아님"]);
    expect(detail({ cause: "few-bids" })).toEqual(["투찰 기록 적음"]);
  });
});

describe("수집 표지 글", () => {
  const asOf = Temporal.Instant.from("2026-12-14T01:42:30Z");

  test("수집 늦음은 서버가 판정한 시각에서 마지막 발행 회차 끝까지 내림한 분을 센다", () => {
    const copy = customerStateCopy("intake.late", { lastPublishedAt: Temporal.Instant.from("2026-12-14T00:50:00Z"), asOf });
    expect(copy.label).toBe("수집 늦음");
    expect(copy.title).toBe("마지막 수집 52분 전");
  });

  test("늦음이 한 시간을 넘으면 시간으로 내림해 보통 갈래의 `N시간 전`과 꼴을 맞춘다", () => {
    const copy = customerStateCopy("intake.late", { lastPublishedAt: Temporal.Instant.from("2026-12-13T23:37:30Z"), asOf });
    expect(copy.title).toBe("마지막 수집 2시간 전");
  });

  test("끝난 회차가 한 번도 없으면 수집 기록이 없다고 쓴다", () => {
    expect(customerStateCopy("intake.late", { lastPublishedAt: null, asOf }).title).toBe("수집 기록 없음");
  });

  test("수집 중은 시작 시각을 서울 시각으로 쓴다", () => {
    const startedAt = Temporal.Instant.from("2026-12-14T01:05:00Z").toZonedDateTimeISO("Asia/Seoul");
    const copy = customerStateCopy("intake.collecting", { startedAt, today: Temporal.PlainDate.from("2026-12-14") });
    expect(copy.title).toBe("수집 중 · 10:05 시작");
    expect(copy.label).toBe("수집 중");
  });

  test("표지를 못 읽으면 시각 자리만 비운다", () => {
    expect(customerStateCopy("intake.unknown").title).toBe("마지막 수집 –");
  });

  test("거꾸로 온 시각은 0분이다", () => {
    expect(minutesBetween(asOf, Temporal.Instant.from("2026-12-14T01:00:00Z"))).toBe(0);
  });
});
