/**
 * @module 책임: 수집과 mart build를 견주는 검사가 함께 쓰는 하루다(ADR 0140, 0140). 낙찰, 유찰, 취소, 정정, 재공고, 재처리, 뒤늦은 관측이 한 번씩 있다. 공고 번호마다
 * 무슨 일이 있었는지는 `COLLECTIONS` 위에 적는다.
 */
import {
  buildRoundSummary, collect, ELIGIBILITY_AREA, MY_PARTY, OTHER_ELIGIBILITY_AREA, OTHER_PARTY, REGIONS, seedCollectedIdentities, type Collection, type RoundObservation,
} from "./collected-rounds.fixture";
import type { TestSql } from "./disposable-database.fixture";

const BOTH = [MY_PARTY, OTHER_PARTY];
/** 2026-12-14(월) 11시(KST) 개찰이다. */
const OPENED = "2026-12-14T02:00:00Z";
/** 다음 날 11시(KST) 개찰이다. */
export const TOMORROW = "2026-12-15T02:00:00Z";
export const openRound = (attempt: number, more: Partial<RoundObservation> = {}): RoundObservation =>
  ({ attempt, revision: attempt + 1000, status: "진행중", openedAt: OPENED, planned: null, roster: null, ...more });
export const awardedRound = (attempt: number, step: number, party = MY_PARTY, more: Partial<RoundObservation> = {}): RoundObservation =>
  ({ attempt, revision: attempt + step * 1000, status: "낙찰", openedAt: OPENED, roster: BOTH, award: { party, rate: "90.123" }, ...more });

/**
 * 첫 build는 12:40(KST), 둘째 build는 20:40에 core를 읽었다. 그 뒤 결과가 21:30에, 새벽 대조가 다음 날 06:30에 들어왔고 다음 build는 07:40이다.
 * - 101 낮에 결과가 나와 둘째 build에 있다. 뒤에 다시 수집하지 않았다.
 * - 102 저녁에 낙찰. 낮의 개정본은 참가제한지역이 달랐다. 103 저녁에 유찰(빈 명단). 111 저녁에 취소.
 * - 104 낮에 결과가 나왔고 새벽 대조가 낙찰 업체와 낙찰률을 고쳤다.
 * - 105 저녁에 처음 본 공고(내일 개찰). 106 저녁에 처음 봤는데 이미 명단이 있는 공고(사흘 전 개찰).
 * - 107 재처리가 명단을 실었다. 다음 build까지 보이지 않는다.
 * - 108 저녁에 유찰, 109는 그 재공고(내일 개찰).
 * - 110 개찰이 공고보다 45일 넘게 뒤인 회차. 112 기초금액을 잃은 정정. 116 낙찰 결정이 없는 명단.
 * - 115 예정가격이 단가인 회차. 참가제한지역이 둘이다.
 * - 113 저녁에 결과가 나왔고, 새벽 대조가 더 이른 관측을 늦게 실었다. 최신은 관측 번호로 고르므로 결과가 남는다.
 * - 114 둘째 build가 읽기 5분 전에 끝난 발행이 실었다. 이미 build에 있다.
 */
export const COLLECTIONS: Readonly<Record<"noon" | "afternoon" | "margin" | "evening" | "replay" | "dawn", Collection>> = {
  noon: {
    mode: "poll-open", endedAt: "2026-12-14T01:00:00Z", progressedAt: "2026-12-14T01:01:00Z",
    rounds: [
      ...[101, 103, 104, 107, 108, 111, 113, 114, 115, 116].map((attempt) => openRound(attempt)),
      openRound(102, { eligibilityAreas: [OTHER_ELIGIBILITY_AREA] }),
      openRound(110, { openedAt: "2026-12-14T02:00:00Z", announcedAt: "2026-10-01T00:00:00Z" }),
      openRound(112, { sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
    ],
  },
  afternoon: {
    mode: "poll-results", endedAt: "2026-12-14T05:00:00Z", progressedAt: "2026-12-14T05:01:02.345678Z",
    rounds: [awardedRound(101, 2), awardedRound(104, 2)],
  },
  margin: {
    mode: "poll-results", endedAt: "2026-12-14T11:34:00Z", progressedAt: "2026-12-14T11:35:00Z",
    rounds: [awardedRound(114, 2, OTHER_PARTY)],
  },
  evening: {
    mode: "poll-results", endedAt: "2026-12-14T12:30:00Z", progressedAt: "2026-12-14T12:31:02.345678Z",
    rounds: [
      awardedRound(102, 2),
      { ...openRound(103), revision: 2103, status: "유찰", roster: [] },
      openRound(105, { openedAt: TOMORROW, sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
      awardedRound(106, 1, OTHER_PARTY, { openedAt: "2026-12-11T02:00:00Z" }),
      { ...openRound(108), revision: 2108, status: "유찰", roster: [] },
      awardedRound(110, 2, MY_PARTY, { announcedAt: "2026-10-01T00:00:00Z" }),
      { ...openRound(111), revision: 2111, status: "공고취소" },
      { ...openRound(112), revision: 2112, base: null },
      awardedRound(113, 2, OTHER_PARTY, { observation: 5113, sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
      awardedRound(115, 2, OTHER_PARTY, { planned: "1250.00", eligibilityAreas: [ELIGIBILITY_AREA, OTHER_ELIGIBILITY_AREA] }),
      { ...openRound(116), revision: 2116, status: "입찰마감", roster: BOTH, planned: "9950000.00" },
    ],
  },
  replay: { mode: "replay", endedAt: "2026-12-14T13:00:00Z", progressedAt: "2026-12-14T13:05:00Z", rounds: [awardedRound(107, 2)] },
  dawn: {
    mode: "daily-reconcile", endedAt: "2026-12-14T21:30:00Z", progressedAt: "2026-12-14T21:31:00Z",
    rounds: [
      awardedRound(104, 3, OTHER_PARTY, { award: { party: OTHER_PARTY, rate: "90.321" } }),
      { ...openRound(113), revision: 3113, observation: 4113 },
      openRound(109, { openedAt: TOMORROW, parent: 108 }),
    ],
  },
};
export const EVENING_AT = "2026-12-14T12:31:02.345Z";

/** 자료를 심고 회차 요약의 첫 build와 둘째 build까지 끝낸다. */
export async function seedUntilSecondBuild(owner: TestSql, regionScheme?: string): Promise<void> {
  await seedCollectedIdentities(owner);
  await collect(owner, COLLECTIONS.noon);
  await buildRoundSummary(owner, { readAt: "2026-12-14T03:40:00Z", activatedAt: "2026-12-14T03:54:00Z", ...(regionScheme === undefined ? {} : { regionScheme }) });
  await collect(owner, COLLECTIONS.afternoon);
  await collect(owner, COLLECTIONS.margin);
  await buildRoundSummary(owner, { readAt: "2026-12-14T11:40:00Z", activatedAt: "2026-12-14T11:54:00Z", ...(regionScheme === undefined ? {} : { regionScheme }) });
}
