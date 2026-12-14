import { describe, expect, test } from 'bun:test';

import type { IntakeLaneStatus } from '@/api/intake';
import { agoText, arrivedMarkText, arrivedSentence, presentIntakeLane } from './present-intake';

const asOf = '2026-12-14T01:42:30Z';
const lane = (overrides: Partial<IntakeLaneStatus>): IntakeLaneStatus => ({
  state: 'fresh',
  lastPublishedAt: '2026-12-14T01:30:00Z',
  runningSince: null,
  ...overrides
});

describe('수집 갈래 글', () => {
  test('보통은 서버 시각에서 마지막 발행까지 내림한 분으로 `마지막 수집 N분 전`이다', () => {
    expect(presentIntakeLane(lane({}), asOf, { showCollecting: false })).toEqual({
      kind: 'quiet',
      text: '마지막 수집 12분 전'
    });
  });

  test('도는 회차가 있어도 결과·넣을 공고는 마지막 수집 시각을 쓴다', () => {
    const collecting = lane({ state: 'collecting', runningSince: '2026-12-14T01:05:00Z' });
    expect(presentIntakeLane(collecting, asOf, { showCollecting: false }).kind).toBe('quiet');
  });

  test('오늘 수집 머리는 도는 회차의 시작 시각을 서울 시각으로 쓴다', () => {
    const collecting = lane({ state: 'collecting', runningSince: '2026-12-14T01:05:00Z' });
    expect(presentIntakeLane(collecting, asOf, { showCollecting: true })).toEqual({
      kind: 'collecting',
      text: '수집 중 · 10:05 시작'
    });
  });

  test('늦음은 짧은 말·분·eaT에서 확인을 사전에서 가져온다', () => {
    const late = lane({ state: 'late', lastPublishedAt: '2026-12-14T00:50:00Z' });
    expect(presentIntakeLane(late, asOf, { showCollecting: false })).toEqual({
      kind: 'late',
      label: '수집 늦음',
      text: '마지막 수집 52분 전',
      actionLabel: 'eaT에서 확인'
    });
  });

  test('표지를 못 읽었거나 갈래를 모르면 `마지막 수집 –`이다', () => {
    const unknown = { kind: 'unknown', text: '마지막 수집 –' } as const;
    expect(presentIntakeLane(null, null, { showCollecting: false })).toEqual(unknown);
    expect(presentIntakeLane(lane({ state: 'unknown' }), asOf, { showCollecting: false })).toEqual(
      unknown
    );
    expect(
      presentIntakeLane(lane({ lastPublishedAt: null }), asOf, { showCollecting: false })
    ).toEqual(unknown);
  });

  test('경과는 1분 안이면 `방금 전`, 한 시간부터 시간, 이틀부터 날로 쓴다', () => {
    expect(agoText('2026-12-14T01:42:00Z', asOf)).toBe('방금 전');
    expect(agoText('2026-12-13T22:40:00Z', asOf)).toBe('3시간 전');
    expect(agoText('2026-12-11T01:00:00Z', asOf)).toBe('3일 전');
  });
});

describe('건수 문장과 줄 표지', () => {
  const batch = { id: 1, count: 3, asOf: '2026-12-14T01:40:00Z' };

  test('건수 문장에는 경과를 넣지 않아 표지를 다시 읽어도 같은 글이다', () => {
    expect(arrivedSentence('결과', batch, '2026-12-14T01:41:00Z')).toBe('새 결과 3건 들어옴');
    expect(arrivedSentence('결과', batch, '2026-12-14T01:59:30Z')).toBe('새 결과 3건 들어옴');
    expect(arrivedSentence('공고', batch, '2026-12-14T01:41:00Z')).toBe('새 공고 3건 들어옴');
  });

  test('수집 뒤 30분이 지나면 건수 문장과 줄 표지를 거둔다', () => {
    expect(arrivedSentence('결과', batch, '2026-12-14T02:10:00Z')).toBe('');
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T02:10:00Z')).toBeNull();
  });

  test('줄 표지는 `방금 들어옴`에서 `N분 전 들어옴`으로 늙는다', () => {
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T01:40:20Z')).toBe('방금 들어옴');
    expect(arrivedMarkText('2026-12-14T01:40:00Z', '2026-12-14T01:52:00Z')).toBe('12분 전 들어옴');
    expect(arrivedMarkText(null, asOf)).toBeNull();
  });
});
