import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { cancelDeadline, nextPassPeriod, terminatedEnd, terminationCut } from "./account-pass-period";

const at = (text: string) => Temporal.Instant.from(text);
const date = (text: string) => Temporal.PlainDate.from(text);

describe("계정 이용권 기간 규칙", () => {
  // KST 2026-12-09 13:00
  const now = at("2026-12-09T04:00:00Z");

  test("이용권이 없는 계정의 1달은 지금부터 다음 달 같은 날 KST 0시까지다 — 만료일은 그 전날이다", () => {
    expect(nextPassPeriod({ now, liveEndsAt: null, length: { kind: "months", months: 1 } })).toEqual({
      kind: "period",
      startsAt: now,
      endsAt: at("2027-01-08T15:00:00Z"),
    });
  });

  test("연장은 지금 끝 시각에서 잇고 끝난 계정에 다시 주면 오늘부터다", () => {
    const liveEnd = at("2027-03-06T15:00:00Z"); // KST 2027-03-07 0시, 옛 만료일 03-06
    expect(nextPassPeriod({ now, liveEndsAt: liveEnd, length: { kind: "months", months: 3 } })).toEqual({
      kind: "period",
      startsAt: liveEnd,
      endsAt: at("2027-06-06T15:00:00Z"),
    });
    const endedYesterday = at("2026-12-08T15:00:00Z");
    expect(nextPassPeriod({ now, liveEndsAt: endedYesterday, length: { kind: "months", months: 1 } })).toMatchObject({
      startsAt: now,
    });
  });

  test("만료일을 직접 고르면 그 다음 날 0시가 끝이고, 시작보다 앞선 만료일은 거절한다", () => {
    expect(nextPassPeriod({ now, liveEndsAt: null, length: { kind: "until", expiresOn: date("2026-12-31") } })).toMatchObject({
      endsAt: at("2026-12-31T15:00:00Z"),
    });
    expect(nextPassPeriod({ now, liveEndsAt: null, length: { kind: "until", expiresOn: date("2026-12-08") } }))
      .toEqual({ kind: "expiry-before-start" });
    // 오늘을 만료일로 주면 오늘 하루다.
    expect(nextPassPeriod({ now, liveEndsAt: null, length: { kind: "until", expiresOn: date("2026-12-09") } }).kind).toBe("period");
  });

  test("달 더하기는 말일을 맞춘다 — 1월 31일에 발급한 1달은 3월로 넘치지 않고 2월 28일 0시에 끝난다", () => {
    const january31 = at("2027-01-31T01:00:00Z");
    expect(nextPassPeriod({ now: january31, liveEndsAt: null, length: { kind: "months", months: 1 } })).toMatchObject({
      endsAt: at("2027-02-27T15:00:00Z"),
    });
  });

  test("취소 기한은 오늘 발급한 줄은 오늘 자정, 미래에 이은 연장 줄은 그 시작이다", () => {
    expect(cancelDeadline({ createdAt: now, startsAt: now })).toEqual(at("2026-12-09T15:00:00Z"));
    const extensionStart = at("2027-03-06T15:00:00Z");
    expect(cancelDeadline({ createdAt: now, startsAt: extensionStart })).toEqual(extensionStart);
  });

  test("해지는 지금·N달 뒤·만료일로 닫고 지난 날로 되감지 않는다", () => {
    expect(terminationCut({ now, point: { kind: "now" } })).toEqual({ kind: "cut", at: now });
    expect(terminationCut({ now, point: { kind: "months", months: 1 } })).toEqual({ kind: "cut", at: at("2027-01-08T15:00:00Z") });
    expect(terminationCut({ now, point: { kind: "on", expiresOn: date("2026-12-20") } }))
      .toEqual({ kind: "cut", at: at("2026-12-20T15:00:00Z") });
    expect(terminationCut({ now, point: { kind: "on", expiresOn: date("2026-12-08") } })).toEqual({ kind: "termination-in-past" });
  });

  test("해지 시점 뒤에 시작하는 줄은 시작 시각으로 잘려 빈 기간이 된다", () => {
    const cut = at("2027-01-08T15:00:00Z");
    expect(terminatedEnd({ startsAt: now, cut })).toEqual(cut);
    const laterStart = at("2027-03-06T15:00:00Z");
    expect(terminatedEnd({ startsAt: laterStart, cut })).toEqual(laterStart);
  });
});
