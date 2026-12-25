import { describe, expect, test } from 'bun:test';

import { kstDateOf } from '../open-auction-rows';
import { matches, type NoticeNarrowing } from './filter';
import { openWorkNotices, untilNextDay, type WorkNotice } from './notices';
import { noticeValuesResponse, organizationRoundsResponse } from './private-responses';
import { RECENT, RECENT_AREAS, RECENT_KINDS } from './recent';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MIDNIGHT = Date.parse('2026-12-25T00:00:00+09:00');
/** 하루를 30분마다 본 48개 시각이다. */
const TIMES = Array.from({ length: 48 }, (_, at) => MIDNIGHT + at * 30 * MINUTE + MINUTE);
/** 화면이 한 번에 그리는 공고 수다. */
const PAGE = 100;

const kstDay = (now: number) => kstDateOf(new Date(now).toISOString());
const pick = (notices: readonly WorkNotice[], query: NoticeNarrowing) =>
  notices.filter((notice) => matches(notice, query));

/** 수집한 때만 뺀 목록이다. 수집한 때는 부른 시각을 따르고 어느 시험도 견주지 않는다. */
const listAt = (now: number) =>
  JSON.stringify(
    openWorkNotices(now).map(({ wire: { observedAt: _, ...wire }, ...rest }) => ({ ...rest, wire }))
  );

/** 처음 연 카드는 값이 있는 첫 공고다. 그 학교에 지난 기록이 있어야 카드 시험이 값과 기록을 함께 본다. */
function firstCardHasRecords(recent: readonly WorkNotice[]): boolean {
  const business = { businessId: '1', linked: true, index: 0 };
  const { rows } = noticeValuesResponse(recent, [business], false);
  const school =
    recent[rows.findIndex(({ summary }) => summary.kind === 'business')]?.wire.organization;
  return (
    school !== undefined &&
    school !== null &&
    organizationRoundsResponse(school.organizationId, '90.000').rounds.length > 0
  );
}

/** 브라우저 시험이 이 자료에 기대는 것들이다. 하나라도 거짓이면 그 시험이 화면과 무관하게 실패한다. */
function expectations(now: number): Readonly<Record<string, boolean>> {
  const all = openWorkNotices(now);
  const recent = pick(all, RECENT);
  const some = (query: NoticeNarrowing) => recent.some((notice) => matches(notice, query));
  const today = kstDay(now);
  const top = recent.slice(0, 24).map(({ wire }) => wire.floorRate?.value);
  return {
    '오늘 올라온 칩': some({ announcedOn: today }),
    '재공고 칩': some({ changeKind: 'rebid' }),
    '하한율 90% 칩': some({ floorRate: '90' }),
    '하한율 88%와 오늘 올라온 칩을 함께': some({ floorRate: '88', announcedOn: today }),
    '오늘 마감': some({ closesOn: today }),
    '내일 마감': some({ closesOn: kstDay(now + DAY) }),
    '지역 모름 칩': pick(all, RECENT_KINDS).some(({ wire }) => wire.eligibilityAreas === null),
    '품목이 적히지 않은 공고가 첫 쪽에 있음': recent.some(({ items }) => items.length === 0),
    '처음 목록이 한 쪽에 다 들어감': recent.length <= PAGE,
    '품목 모름을 빼도 41번째 공고가 있음':
      recent.filter(({ items }) => items.length > 0).length > 40,
    '지역만 거른 목록은 한 쪽을 넘음': pick(all, RECENT_AREAS).length > PAGE,
    '처음 연 카드의 학교에 지난 기록이 있음': firstCardHasRecords(recent),
    '하한율 90%인 첫 공고에 기초금액이 있음':
      recent.find(({ wire }) => wire.floorRate?.value === '90.000')!.wire.baseAmount !== null,
    '위 24건에 하한율 88%와 90%가 함께 있음': top.includes('88.000') && top.includes('90.000')
  };
}

describe('넣을 공고 시험 자료', () => {
  test('같은 날에는 어느 시각에 만들어도 같은 공고가 같은 차례로 나온다', () => {
    const first = listAt(MIDNIGHT);
    const others = [...TIMES, MIDNIGHT + DAY - 1].filter((now) => listAt(now) !== first);
    expect(others.map((now) => new Date(now).toISOString())).toEqual([]);
  }, 60_000);

  test('하루 어느 시각에 돌려도 칩·건수·쪽 시험이 기대하는 공고가 있다', () => {
    const missing = TIMES.flatMap((now) =>
      Object.entries(expectations(now)).flatMap(([name, held]) =>
        held ? [] : [`${new Date(now).toISOString()} ${name}`]
      )
    );
    expect(missing).toEqual([]);
  }, 60_000);

  test('마감이 빠른 순이고 마감이 같으면 공고 번호 순이며, 이미 지난 마감이 없다', () => {
    const now = MIDNIGHT + DAY - 2 * MINUTE;
    const keys = openWorkNotices(now).map(({ wire }) => [
      Date.parse(wire.closesAt!),
      Number(wire.auctionAttemptId)
    ]);
    expect(keys).toEqual(keys.toSorted(([a, left], [b, right]) => a! - b! || left! - right!));
    expect(keys[0]![0]).toBeGreaterThan(now);
  });

  test('자정까지 남은 시간은 한국 시각으로 세고, 자정이 지나면 새 날의 목록이다', () => {
    expect(untilNextDay(MIDNIGHT)).toBe(DAY);
    expect(untilNextDay(MIDNIGHT + DAY - 30_000)).toBe(30_000);
    expect(openWorkNotices(MIDNIGHT + DAY - 1)[0]!.closesOn).toBe('2026-12-25');
    expect(openWorkNotices(MIDNIGHT + DAY)[0]!.closesOn).toBe('2026-12-26');
  });
});
