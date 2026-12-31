import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import type { PanelFacts } from '../judge/panel-facts';
import { createFactCollector, type FactPorts } from './collect-facts';

const BUILD = { buildId: '1', sourceReleaseId: null, calcVersion: 'v1', computedAt: '2026-12-31T00:30:00Z', coverage: 'complete' as const, regionScheme: null };
const TODAY = { day: '2026-12-31', total: 0, notices: [], meta: { asOf: '2026-12-31T00:42:00Z', calculationVersion: 'panel-today-1', snapshotBuild: BUILD, firmRoundBuild: BUILD } };
const NOT_USED = async () => { throw new Error('이 시험은 묻지 않는다'); };

function collectorAt(answer: { status: number; body: unknown }) {
  let elapsed = 0;
  const ports: FactPorts = { session: NOT_USED, businesses: NOT_USED, bidValue: NOT_USED, panelNotice: NOT_USED, readiness: NOT_USED, panelToday: async () => answer };
  return { collector: createFactCollector(ports, () => elapsed), pass: (ms: number) => { elapsed += ms; } };
}
const facts = (account: string): PanelFacts =>
  ({ reading: null, session: { kind: 'signed-in', account }, now: Temporal.ZonedDateTime.from('2026-12-31T09:42:00+09:00[Asia/Seoul]') });

describe('다시 묻지 않을 답', () => {
  test('오늘 넣을 공고는 같은 계정이면 잠시 다시 묻지 않고, 계정이 바뀌거나 시간이 지나면 다시 묻는다', async () => {
    const { collector, pass } = collectorAt({ status: 200, body: TODAY });
    expect(collector.next(facts('a***@example.com')).request).toEqual({ kind: 'panel-today' });
    await collector.ask({ kind: 'panel-today' }, facts('a***@example.com'));
    expect(collector.next(facts('a***@example.com'))).toMatchObject({ request: { kind: 'none' }, facts: { today: { kind: 'answered' } } });
    expect(collector.next(facts('b***@example.com')).request.kind).toBe('panel-today');
    pass(60_000);
    expect(collector.next(facts('a***@example.com')).request.kind).toBe('panel-today');
  });

  test('실패한 답은 들고 있지 않아 다음에 바로 다시 묻는다', async () => {
    const { collector } = collectorAt({ status: 503, body: null });
    expect(await collector.ask({ kind: 'panel-today' }, facts('a***@example.com'))).toMatchObject({ today: { kind: 'unavailable' } });
    expect(collector.next(facts('a***@example.com')).request.kind).toBe('panel-today');
  });
});
