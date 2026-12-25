import { describe, expect, test } from 'bun:test';

import { awarded, notice, openingDay, SIDO } from '../__fixtures__/opening-day';
import { dayMessage } from './day-message';
import { dayView, type DayWho } from './day-view';
import { openingNotices } from './opening-notice';

const viewOf = (
  auctions: Parameters<typeof openingDay>[0],
  over: { sido?: string | null; who?: DayWho } = {}
) =>
  dayView(openingNotices(openingDay(auctions)), new Map(), {
    sido: null,
    who: 'all',
    sort: 'floor',
    ...over
  });
const country = {
  pane: 'picture',
  areaName: null,
  dayTotal: 1,
  areaTotal: 1,
  areaPending: false,
  unread: false
} as const;

describe('그릴 공고가 없을 때의 문장', () => {
  test('그릴 공고가 있으면 말하지 않는다', () => {
    expect(dayMessage(viewOf([awarded('1')]), country)).toBeNull();
  });

  test('개찰이 없는 날은 이전 개찰일로 보낸다', () => {
    expect(dayMessage(viewOf([]), { ...country, dayTotal: 0, areaTotal: 0 })).toEqual({
      text: '이날 개찰된 공고가 없어요',
      action: 'previous-day'
    });
  });

  test('고른 지역에 개찰이 없으면 전국으로 보낸다', () => {
    const view = viewOf([awarded('1')], { sido: SIDO.busan });
    expect(dayMessage(view, { ...country, areaName: '부산', areaTotal: 0 })).toEqual({
      text: '이날 부산에서 개찰된 공고가 없어요',
      action: 'whole-country'
    });
  });

  test('넣은 공고가 없으면 고른 지역을 함께 말한다', () => {
    const view = viewOf([awarded('1')], { who: 'mine' });
    expect(dayMessage(view, country)?.text).toBe('이날 넣은 공고가 없어요');
    expect(dayMessage(view, { ...country, areaName: '경남' })).toEqual({
      text: '이날 경남에 넣은 공고가 없어요',
      action: 'all-notices'
    });
  });

  test('개찰 전 공고만 있으면 아직 결과가 없다고 하고, 표에서는 그 묶음을 보이므로 말하지 않는다', () => {
    const view = viewOf([notice('1', 'scheduled')]);
    expect(dayMessage(view, country)?.text).toBe('아직 나온 결과가 없어요');
    expect(dayMessage(view, { ...country, pane: 'table' })).toBeNull();
  });

  test('수집이 밀렸으면 결과가 없다거나 안 나왔다고 하지 않는다', () => {
    const unread = { text: '들어온 결과가 아직 없어요', action: 'previous-day' } as const;
    const late = { ...country, unread: true };
    expect(dayMessage(viewOf([notice('1', 'scheduled')]), late)).toEqual(unread);
    expect(dayMessage(viewOf([]), { ...late, dayTotal: 0, areaTotal: 0 })).toEqual(unread);
  });

  test('명단을 다 받지 못한 날에는 넣은 공고가 없다고 하지 않고 모든 공고로 보낸다', () => {
    const view = viewOf([awarded('1'), notice('2', 'scheduled')], { who: 'mine' });
    const told = {
      text: '업체 명단이 아직 다 들어오지 않아 넣은 공고를 확인하지 못했어요',
      action: 'all-notices'
    } as const;
    const today = { ...country, dayTotal: 2, areaTotal: 2 };
    expect(dayMessage(view, { ...today, areaPending: true })).toEqual(told);
    expect(dayMessage(view, { ...today, unread: true })).toEqual(told);
  });

  test('수집이 밀려도 고른 지역에 개찰이 없는 것과 유찰은 그대로 말한다', () => {
    const late = { ...country, unread: true };
    const busan = viewOf([awarded('1')], { sido: SIDO.busan });
    expect(dayMessage(busan, { ...late, areaName: '부산', areaTotal: 0 })?.action).toBe(
      'whole-country'
    );
    expect(dayMessage(viewOf([notice('1', 'failed')]), late)?.action).toBe('table');
  });

  test('유찰만 있으면 기다리라고 하지 않고 표로 보낸다', () => {
    expect(dayMessage(viewOf([notice('1', 'failed')]), country)).toEqual({
      text: '그림에 표시할 결과가 없어요',
      action: 'table'
    });
  });
});
