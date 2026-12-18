import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { TODAY_AS_OF, todayResponse } from '@/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';
import { presentTodaySummary } from './present-today-summary';

const status = (
  notices: IntakeStatusV1Response['notices'],
  results: IntakeStatusV1Response['results'] = notices
): IntakeStatusV1Response => ({
  notices,
  results,
  visible: { openAuctionBuildId: '41', roundSummaryBuildId: '12' },
  asOf: TODAY_AS_OF
});

const lanes = {
  notices: { response: todayResponse('notices'), batch: null, queued: 0 },
  results: { response: todayResponse('results'), batch: null, queued: 0 }
};

describe('오늘 수집 머리 띠', () => {
  test('두 숫자는 시도 거름과 무관한 그 날 전체 건수다', () => {
    const view = presentTodaySummary({ status: null, ...lanes, paused: false });
    expect(view.notices.count).toEqual({ kind: 'value', number: '24', unit: '건' });
    expect(view.results.count).toEqual({ kind: 'value', number: '7', unit: '건' });
  });

  test('도는 회차가 있으면 머리 한 줄이 `수집 중 · HH:MM 시작`이다', () => {
    const view = presentTodaySummary({
      status: status(
        { state: 'collecting', lastPublishedAt: '2026-12-11T01:30:40Z', runningSince: '2026-12-11T01:40:00Z' },
        { state: 'fresh', lastPublishedAt: '2026-12-11T01:39:00Z', runningSince: null }
      ),
      ...lanes,
      paused: false
    });
    expect(view.notices.header.lane).toEqual({ kind: 'collecting', text: '수집 중 · 10:40 시작' });
    expect(view.results.header.lane).toEqual({ kind: 'quiet', text: '마지막 수집 1분 전' });
    expect(view.lane).toEqual({ kind: 'collecting', text: '수집 중 · 10:40 시작' });
  });

  test('한 갈래만 늦어도 머리 한 줄은 늦음을 말한다', () => {
    const view = presentTodaySummary({
      status: status(
        { state: 'fresh', lastPublishedAt: '2026-12-11T01:39:00Z', runningSince: null },
        { state: 'late', lastPublishedAt: '2026-12-10T23:40:00Z', runningSince: null }
      ),
      ...lanes,
      paused: false
    });
    expect(view.lane).toMatchObject({ kind: 'late', label: '수집 늦음' });
  });

  test('늦음은 진한 글과 eaT에서 확인을 낸다', () => {
    const view = presentTodaySummary({
      status: status({ state: 'late', lastPublishedAt: '2026-12-10T23:40:00Z', runningSince: null }),
      ...lanes,
      paused: false
    });
    expect(view.notices.header.lane).toMatchObject({ kind: 'late', label: '수집 늦음', actionLabel: 'eaT에서 확인' });
  });

  test('표지를 못 읽으면 마지막 수집 –이다', () => {
    const view = presentTodaySummary({ status: null, ...lanes, paused: false });
    expect(view.notices.header.lane).toMatchObject({ kind: 'unknown', text: '마지막 수집 –' });
  });

  test('기다리는 줄이 있으면 칸 머리가 `새 공고 N건 · 맨 위로`를 낸다', () => {
    const view = presentTodaySummary({
      status: null,
      notices: { ...lanes.notices, queued: 3 },
      results: lanes.results,
      paused: true
    });
    expect(view.notices.header.waiting).toEqual({ kind: 'queued', text: '새 공고 3건 · 맨 위로' });
    expect(view.results.header.waiting).toEqual({ kind: 'none' });
    expect(view.pauseHint).toBe('자동 반영 다시 켜기');
  });
});
