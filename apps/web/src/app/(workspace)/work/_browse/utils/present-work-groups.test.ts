import { describe, expect, test } from 'bun:test';

import {
  WORK_AS_OF,
  WORK_BUSINESSES,
  WORK_ROWS,
  kst
} from '@/app/(workspace)/work/__fixtures__/work-board';
import { presentWorkBusinesses } from '@/app/(workspace)/work/__fixtures__/work-businesses';
import { presentWorkGroups, type WorkRow } from './present-work-groups';

const businesses = presentWorkBusinesses(WORK_BUSINESSES, []);
const rows: readonly WorkRow[] = WORK_ROWS.map((wire) => ({ wire, arrivedAt: null }));

const groupsAt = (now: string) =>
  presentWorkGroups({ rows, now, businesses, selectedBusinesses: [] });

describe('넣을 공고 마감 묶음(present-work-groups)', () => {
  test('오늘은 마감 시각으로, 내일부터는 마감일로 묶고 마감 순으로 둔다', () => {
    const groups = groupsAt(WORK_AS_OF);
    expect(groups.map((group) => group.head.title)).toEqual([
      '09:00 마감',
      '10:00 마감',
      '내일 15일(화) 마감',
      '16일(수) 마감'
    ]);
    expect(groups.map((group) => group.head.count)).toEqual(['3건', '2건', '1건', '1건']);
    expect(groups[0]!.head.anchor).toBe('due-today-09:00');
  });

  test('남은 시간은 오늘 첫 묶음에만 붙는다', () => {
    const groups = groupsAt(WORK_AS_OF);
    expect(groups[0]!.head.due).not.toBeNull();
    expect(groups.slice(1).every((group) => group.head.due === null)).toBe(true);
  });

  test('서버 시각이 마감을 지나면 그 줄과 빈 묶음을 뺀다', () => {
    const groups = groupsAt(kst('2026-12-14', '09:00'));
    expect(groups[0]!.head.title).toBe('10:00 마감');
    expect(groups.flatMap((group) => group.rows).some((row) => row.key === '501')).toBe(false);
  });

  test('바로 위 줄과 같은 학교면 이어지는 줄로 표시한다', () => {
    const [first] = groupsAt(WORK_AS_OF);
    expect(first!.rows.map((row) => row.continued)).toEqual([false, true, false]);
    expect(first!.rows[1]!.school).toBe('가온초등학교');
  });

  test('하한율은 뒤 0을 떼고 기초금액은 원 단위로 두며, 품목이 여럿이면 전체 글을 따로 든다', () => {
    const [first, second] = groupsAt(WORK_AS_OF);
    expect(first!.rows[0]!.floor).toBe('90%');
    expect(first!.rows[0]!.base).toBe('53,500,000원');
    expect(second!.rows[1]!.floor).toBe('88%');
    expect(first!.rows[1]!.itemFull).not.toBeNull();
  });

  test('줄마다 eaT에서 열 공고의 id·공고번호·학교를 싣고, 응답에 id가 없으면 모른다고 둔다', () => {
    const [wire] = WORK_ROWS;
    const eatNoticeOf = (over: Partial<typeof wire>) =>
      presentWorkGroups({
        rows: [{ wire: { ...wire!, ...over }, arrivedAt: null }],
        now: WORK_AS_OF,
        businesses,
        selectedBusinesses: []
      })[0]!.rows[0]!.eatNotice;
    const { displayBidNo } = wire!;
    expect(eatNoticeOf({ externalBidId: '900000000001' })).toEqual({
      externalBidId: '900000000001',
      displayBidNo,
      school: '가온초등학교'
    });
    expect(eatNoticeOf({}).externalBidId).toBeNull();
  });

  test('마감 시각을 모르는 줄은 맨 끝 한 묶음이다', () => {
    const unknown: WorkRow = {
      wire: { ...WORK_ROWS[0]!, auctionId: '599', closesAt: null },
      arrivedAt: null
    };
    const groups = presentWorkGroups({
      rows: [...rows, unknown],
      now: WORK_AS_OF,
      businesses,
      selectedBusinesses: []
    });
    expect(groups.at(-1)!.head.title).toBe('마감 시각 모름');
  });
});
