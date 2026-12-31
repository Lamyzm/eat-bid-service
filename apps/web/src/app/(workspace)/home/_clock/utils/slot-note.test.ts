import { describe, expect, test } from 'bun:test';

import { waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { closingRow, kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import type { HourNote, HourSlot } from './day-board';
import { dayNotices, type DayNoticesInput } from './day-notices';
import { othersNote, slotNote } from './slot-note';

const NOW = Date.parse(kst(10, 42));
const TODAY = '2026-11-23';
const slot = (
  note: HourNote | null,
  input: Partial<Pick<DayNoticesInput, 'listed' | 'rows'>> = {}
): HourSlot => ({
  hour: 14,
  count: 1,
  state: note === null ? 'next' : 'past',
  note,
  notices: dayNotices({
    now: NOW,
    listed: [],
    rows: [],
    countedHours: [],
    entered: null,
    states: null,
    ...input
  })
});

describe('시각 제목 옆의 한마디', () => {
  const at = { day: TODAY, today: TODAY, now: NOW };

  test('마감 전이면 마감까지, 개찰 전이면 개찰까지 남은 시간이다', () => {
    const listed = [openAuction('1', kst(14)), openAuction('2', kst(12))];
    expect(slotNote(slot(null, { listed }), at)).toBe('18분 뒤 마감');
    const rows = [closingRow(waitingRow({ openedAt: kst(11) }))];
    expect(slotNote(slot({ kind: 'waiting', text: '개찰 전' }, { rows }), at)).toBe('18분 뒤 개찰');
    expect(slotNote(slot({ kind: 'waiting', text: '개찰 전' }), at)).toBe('개찰 전');
  });

  test('시각 줄 밖의 묶음은 개찰 시각이 섞였으면 다음 개찰의 시각만 말한다', () => {
    const at15 = { opensAt: kst(15) };
    const at11 = { opensAt: kst(11) };
    const opened = { opensAt: kst(10) };
    expect(othersNote([at11, at11], NOW)).toBe('18분 뒤 개찰');
    expect(othersNote([at15, at11, at11], NOW)).toBe('다음 개찰 11:00');
    expect(othersNote([opened, at11], NOW)).toBe('다음 개찰 11:00');
    expect(othersNote([opened, { opensAt: null }], NOW)).toBeNull();
  });

  test('개찰했으면 결과를 말한다', () => {
    expect(slotNote(slot({ kind: 'won', text: '낙찰 1건' }), at)).toBe('낙찰 1건');
    expect(slotNote(slot({ kind: 'roster-pending', text: '명단 나오기 전' }), at)).toBe(
      '명단 나오기 전'
    );
    expect(slotNote(slot({ kind: 'no-win', text: '낙찰 없음' }), at)).toBe('결과가 나왔어요');
    expect(slotNote(slot({ kind: 'unknown', text: '결과 모름' }), at)).toBe('결과 모름');
  });

  test('다음 마감일이면 날짜를 말한다', () => {
    expect(slotNote(slot(null), { ...at, day: '2026-11-24' })).toContain('11월 24일');
  });
});
