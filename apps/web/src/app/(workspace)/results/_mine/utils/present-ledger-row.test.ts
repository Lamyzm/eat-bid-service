import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';
import { Temporal } from '@eatbid/domain';

import { formatBidValuePercent } from '@/shared/lib/number-format';

import { presentLedgerRow } from './present-ledger-row';

const rows = myLedgerRows(['101', '102', '103', '104']);
const pick = (predicate: (row: (typeof rows)[number]) => boolean) => {
  const row = rows.find(predicate);
  if (row === undefined) throw new Error('표본 줄이 있어야 한다.');
  return row;
};
const view = (row: (typeof rows)[number]) =>
  presentLedgerRow({ source: { kind: 'opened', row }, business: '오뚜기축산' });
const ahead = (row: (typeof rows)[number]) =>
  Temporal.Instant.compare(
    Temporal.Instant.from(row.openedAt),
    Temporal.Instant.from(RESULTS_NOW)
  ) > 0;

describe('결과 한 줄 표시', () => {
  test('하한 위 줄은 내 값과 낙찰 값의 차이를 부호 붙은 %p로 곁에 둔다', () => {
    const line = view({
      ...pick((row) => row.result === 'above-floor' && row.outcome.state === 'awarded')
    });
    expect(line.result.text).toBe('하한 위');
    expect(line.result.sub).toMatch(/^낙찰가보다 0\.\d{3}%p (높아요|낮아요)$/);
    expect(line.mark).toBe('above-floor');
  });

  test('하한미달 줄은 하한보다 얼마나 아래인지를 부호 없이 말하고 빨강 말이다', () => {
    const line = view(pick((row) => row.result === 'below-floor'));
    expect(line.result).toMatchObject({ text: '하한미달', tone: 'under' });
    expect(line.result.sub).toMatch(/^하한보다 0\.\d{3}%p 낮아요$/);
  });

  test('내 사업장이 딴 줄은 낙찰 업체 자리에 그 사업장과 내 사업장 표지를 둔다', () => {
    const line = view(pick((row) => row.result === 'won'));
    expect(line.result).toEqual({ text: '낙찰', tone: 'won', sub: null });
    expect(line.winner).toMatchObject({ name: '오뚜기축산', mine: true });
  });

  test('개찰 전은 서버가 따로 실은 줄 종류로만 정하고, 결과 말 명단 대기는 시각과 무관하게 명단 나오기 전이다(#1113)', () => {
    const waiting = pick((row) => row.result === 'roster-pending' && !ahead(row));
    const { result: _result, ...beforeRow } = pick(ahead);
    const before = presentLedgerRow({
      source: { kind: 'before-opening', row: beforeRow },
      business: '오뚜기축산'
    });
    expect(view(waiting).result.text).toBe('명단 나오기 전');
    expect(view(waiting).mark).toBe('roster-waiting');
    expect(view(waiting).beforeOpening).toBe(false);
    expect(before.result).toEqual({ text: '개찰 전', tone: 'quiet', sub: null });
    expect(before.mark).toBe('before-opening');
    expect(before.beforeOpening).toBe(true);
    expect(before.mine).toBe('–');
  });

  test('그때 값이 있으면 같게·다르게를, 없으면 까닭만 낸다', () => {
    const receiving = view(
      pick((row) => row.eatbid.state === 'value' && row.own?.value !== null && row.own !== null)
    );
    expect(receiving.thenValue.kind).toBe('value');
    if (receiving.thenValue.kind === 'value')
      expect(receiving.thenValue.compare).toMatch(/^(같게 넣음|0\.\d{3}%p (높게|낮게) 넣음)$/);
    const outside = view(pick((row) => row.eatbid.state === 'none'));
    expect(outside.thenValue).toEqual({ kind: 'none', reason: '값을 계산하지 못했어요' });
  });

  test('이용권 밖 달이어도 미리 계산해 둔 값을 보이고, 받은 값이 아니라 같게·다르게는 붙이지 않는다(#1150)', () => {
    const outside = pick((row) => row.eatbid.state === 'none' && row.own?.value != null);
    const ownValue = outside.own?.value;
    if (ownValue == null) throw new Error('넣은 값이 있는 표본 줄이 있어야 한다.');
    const withPrior = view({
      ...outside,
      beforePass: {
        value: ownValue,
        modelVersion: '0123456789ab',
        trainingFromMonth: '2023-10',
        trainingThroughMonth: '2026-09'
      }
    });
    expect(withPrior.thenValue).toEqual({
      kind: 'value',
      rate: formatBidValuePercent(ownValue.rate.value),
      compare: null
    });
  });

  test('개찰 시각은 KST 시:분이다', () => {
    expect(view(pick((row) => row.openedAt === '2026-12-14T00:30:00Z')).time).toBe('09:30');
  });

  test('그때 값의 넷째 자리는 eaT 칸 옆 표시처럼 버리고 견준다 — 그 값을 그대로 넣었으면 같게 넣음이다(#1058)', () => {
    const base = pick(
      (row) => row.eatbid.state === 'value' && row.own !== null && row.own.value !== null
    );
    if (base.eatbid.state !== 'value' || base.own === null || base.own.value === null)
      throw new Error('표본 줄이 있어야 한다.');
    const shownValue = base.eatbid.value;
    const ownBid = base.own;
    const ownValue = base.own.value;
    const withRates = (shown: string, own: string) =>
      view({
        ...base,
        eatbid: {
          state: 'value',
          modelVersion: '207040fa1412',
          value: { ...shownValue, rate: { ...shownValue.rate, value: shown } }
        },
        own: { ...ownBid, value: { ...ownValue, rate: { ...ownValue.rate, value: own } } }
      }).thenValue;
    // eaT는 88.5859를 88.585로 보인다. 넣은 투찰률 88.585와 같다.
    expect(withRates('88.5859', '88.585')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: '같게 넣음'
    });
    expect(withRates('88.5859', '88.586')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: '0.001%p 높게 넣음'
    });
    expect(withRates('88.5859', '88.584')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: '0.001%p 낮게 넣음'
    });
  });

  test('끝난 공고는 다시 계산한 값을 보이고, 받은 값과 다르면 같게·다르게를 붙이지 않는다(PDR-0034)', () => {
    const base = pick((row) => row.eatbid.state === 'value' && row.own?.value != null);
    const shown = base.eatbid.state === 'value' ? base.eatbid.value : null;
    if (shown === null) throw new Error('표본 값이 있어야 한다.');
    const replayed = view({
      ...base,
      replay: {
        state: 'value',
        value: { ...shown, rate: { ...shown.rate, value: '89.9000' } },
        modelId: 'v6',
        won: false,
        inSample: false
      }
    }).thenValue;
    expect(replayed).toEqual({
      kind: 'value',
      rate: formatBidValuePercent('89.9000'),
      compare: null
    });
    const notOffered = view({
      ...base,
      replay: { state: 'none', reason: 'not-offered' }
    }).thenValue;
    expect(notOffered).toEqual({ kind: 'none', reason: '이 공고는 값을 드리지 않아요' });
    const missing = view({ ...base, replay: { state: 'none', reason: 'not-computed' } }).thenValue;
    expect(missing).toEqual({ kind: 'none', reason: '값을 계산하지 못했어요' });
  });
});
