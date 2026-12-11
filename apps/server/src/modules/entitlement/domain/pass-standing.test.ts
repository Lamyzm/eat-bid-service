import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { passStanding } from "./pass-standing";

const at = (text: string) => Temporal.Instant.from(text);
/** KST 0시는 전날 15:00 UTC다. */
const kstMidnight = (date: string) => Temporal.PlainDate.from(date).toZonedDateTime({ timeZone: "Asia/Seoul" }).toInstant();
const period = (from: string, to: string) => ({ startsAt: kstMidnight(from), endsAt: kstMidnight(to) });
const NOW = at("2026-12-11T03:00:00Z"); // KST 2026-12-11 12:00

describe("이용권 상태 판정", () => {
  test("줄이 없으면 받은 적 없음이다", () => {
    expect(passStanding([], NOW, 7)).toEqual({ kind: "none" });
  });

  test("지금을 품는 줄이 있으면 이용 중이고 만료일은 끝 전날이다", () => {
    const standing = passStanding([period("2026-12-01", "2027-01-01")], NOW, 7);
    expect(standing.kind).toBe("active");
    if (standing.kind !== "active") return;
    expect(standing.expiresOn.toString()).toBe("2026-12-31");
    expect(standing.endingSoon).toBe(false);
  });

  test("연장으로 이어 붙은 줄은 마지막 끝까지 만료일로 센다", () => {
    const standing = passStanding([period("2026-12-01", "2026-12-15"), period("2026-12-15", "2027-01-15")], NOW, 7);
    expect(standing.kind === "active" && standing.expiresOn.toString()).toBe("2027-01-14");
  });

  test("틈을 두고 떨어진 뒷줄은 만료일에 넣지 않는다", () => {
    const standing = passStanding([period("2026-12-01", "2026-12-15"), period("2026-12-20", "2027-01-20")], NOW, 7);
    expect(standing.kind === "active" && standing.expiresOn.toString()).toBe("2026-12-14");
  });

  test("끝이 7일 뒤 안쪽이면 만료 7일 전이고 바깥이면 아니다", () => {
    const inside = passStanding([period("2026-12-01", "2026-12-18")], NOW, 7);
    const outside = passStanding([period("2026-12-01", "2026-12-19")], NOW, 7);
    expect(inside.kind === "active" && inside.endingSoon).toBe(true);
    expect(outside.kind === "active" && outside.endingSoon).toBe(false);
  });

  test("끝난 줄만 있으면 만료이고 가장 늦은 끝의 전날을 만료일로 낸다", () => {
    const standing = passStanding([period("2026-10-01", "2026-11-01"), period("2026-11-01", "2026-12-01")], NOW, 7);
    expect(standing.kind).toBe("ended");
    expect(standing.kind === "ended" && standing.expiresOn.toString()).toBe("2026-11-30");
  });

  test("끝 시각 바로 그때는 이미 끝났다(반열림)", () => {
    const endsAt = kstMidnight("2026-12-11");
    expect(passStanding([period("2026-11-11", "2026-12-11")], endsAt, 7).kind).toBe("ended");
  });

  test("해지로 비운 줄은 아무 시각도 품지 않는다", () => {
    const emptied = { startsAt: kstMidnight("2026-12-01"), endsAt: kstMidnight("2026-12-01") };
    expect(passStanding([emptied], NOW, 7)).toEqual({ kind: "none" });
  });

  test("아직 시작하지 않은 줄만 있으면 지금 값을 받지 못하므로 받은 적 없음이다", () => {
    expect(passStanding([period("2026-12-20", "2027-01-20")], NOW, 7)).toEqual({ kind: "none" });
  });

  test("겹쳐 이어지는 줄도 사슬로 따라가고 줄 순서와 상관없이 같은 답이다", () => {
    const periods = [period("2026-12-01", "2026-12-20"), period("2026-12-15", "2027-01-15"), period("2027-01-10", "2027-02-10")];
    const forward = passStanding(periods, NOW, 7);
    const backward = passStanding([...periods].reverse(), NOW, 7);
    expect(forward.kind === "active" && forward.expiresOn.toString()).toBe("2027-02-09");
    expect(backward).toEqual(forward);
  });

  test("끝난 줄과 아직 시작하지 않은 줄이 함께 있으면 지금은 만료다", () => {
    const standing = passStanding([period("2026-11-01", "2026-12-01"), period("2026-12-20", "2027-01-20")], NOW, 7);
    expect(standing.kind === "ended" && standing.expiresOn.toString()).toBe("2026-11-30");
  });

  test("하루 끝 무렵에도 7일 창은 KST 달력으로 센다", () => {
    const lateNight = at("2026-12-11T14:59:00Z"); // KST 2026-12-11 23:59
    const inside = passStanding([period("2026-12-01", "2026-12-18")], lateNight, 7);
    const outside = passStanding([period("2026-12-01", "2026-12-19")], lateNight, 7);
    expect(inside.kind === "active" && inside.endingSoon).toBe(true);
    expect(outside.kind === "active" && outside.endingSoon).toBe(false);
  });
});
