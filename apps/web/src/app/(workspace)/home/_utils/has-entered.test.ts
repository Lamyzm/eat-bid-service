import { describe, expect, test } from 'bun:test';

import { figures, homeResponse, replayFigures } from '@/app/(workspace)/home/__fixtures__/home';
import { hasEntered } from './has-entered';

const never = [{ businessId: '1', linked: false, extensionConnectedAt: null }];

describe('공고에 넣은 적이 있는 계정', () => {
  test('eaT 명단에서 찾은 사업장이 하나라도 있으면 넣은 적이 있다', () => {
    expect(hasEntered(homeResponse())).toBe(true);
    expect(hasEntered(homeResponse({ businesses: never }))).toBe(false);
  });

  test('명단에서 아직 찾지 못했어도 이번 달에 넣은 공고가 있으면 넣은 적이 있다', () => {
    const thisMonth = {
      kind: 'rows' as const,
      month: '2026-11',
      figures: figures({ entered: 1, rosterPending: 1 }),
      days: [],
      total: 0,
      rows: []
    };
    expect(hasEntered(homeResponse({ businesses: never, thisMonth }))).toBe(true);
  });

  test('eatbid 값이 있는 공고 수로는 정하지 않는다', () => {
    const replayWins = {
      kind: 'counted' as const,
      fromMonth: '2025-12',
      throughMonth: '2026-11',
      figures: replayFigures({ compared: 3 }),
      months: []
    };
    expect(hasEntered(homeResponse({ businesses: never, replayWins }))).toBe(false);
  });
});
