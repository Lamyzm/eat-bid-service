import { describe, expect, test } from 'bun:test';

import { eatbidStateOf } from './ledger-result';
import { inSampleOf, withReplayValue } from './replay-values';
import { ledgerRow, ledgerValue } from '../__fixtures__/ledger';

describe('다시 계산한 값으로 옮기기', () => {
  test('다시 계산한 값이 있으면 eatbid 값으로 옮기고 낙찰은 재생 판정을 따른다', () => {
    const row = withReplayValue({
      ...ledgerRow({}),
      replay: {
        state: 'value',
        // 낙찰 값 89.400보다 높지만 재생은 이 업체 줄을 뺀 다음 업체를 이긴다고 판정했다.
        value: ledgerValue('89.9000'),
        modelId: 'k2',
        won: true,
        inSample: true
      }
    });

    expect(row.eatbid.state).toBe('value');
    expect(eatbidStateOf(row)).toBe('won');
    expect(inSampleOf(row)).toBe(true);
  });

  test('다시 계산한 값이 없으면 이용권과 상관없이 계산 전이다', () => {
    const row = withReplayValue({
      ...ledgerRow({}),
      replay: { state: 'none', reason: 'not-offered' }
    });

    expect(row.eatbid).toEqual({ state: 'none', reason: 'not-computed' });
  });
});
