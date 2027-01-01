import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '../__fixtures__/ledger';
import { eatbidStateOf, ownStateOf } from './ledger-result';

describe('결과 상태 가르기', () => {
  test('내가 넣은 값은 유찰·결과 모름을 먼저 보고 그다음 낙찰·하한미달·하한 위로 가른다', () => {
    expect(ownStateOf(ledgerRow())).toBe('above');
    expect(
      ownStateOf(
        ledgerRow({ own: { value: ledgerValue('89.4000'), belowFloor: false, won: true } })
      )
    ).toBe('won');
    expect(
      ownStateOf(
        ledgerRow({ own: { value: ledgerValue('88.9000'), belowFloor: true, won: false } })
      )
    ).toBe('below');
    expect(ownStateOf(ledgerRow({ outcome: { state: 'failed' } }))).toBe('failed');
    expect(ownStateOf(ledgerRow({ outcome: { state: 'undetermined' } }))).toBe('unknown');
    expect(ownStateOf(ledgerRow({ own: { value: null, belowFloor: null, won: false } }))).toBe(
      'unknown'
    );
    expect(ownStateOf(ledgerRow({ own: null }))).toBeNull();
  });

  test('eatbid 값은 하한보다 낮으면 하한미달, 낙찰 값보다 낮으면 낙찰, 같으면 내 낙찰일 때만 낙찰이다', () => {
    expect(eatbidStateOf(ledgerRow())).toBe('won');
    const at = (rate: string, ownWon = false) =>
      eatbidStateOf(
        ledgerRow({
          eatbid: { state: 'value', value: ledgerValue(rate), modelVersion: 'm' },
          own: { value: ledgerValue('89.4000'), belowFloor: false, won: ownWon }
        })
      );
    expect(at('89.0999')).toBe('below');
    expect(at('89.4000')).toBe('above');
    expect(at('89.4000', true)).toBe('won');
    expect(at('89.5000')).toBe('above');
    expect(
      eatbidStateOf(ledgerRow({ eatbid: { state: 'none', reason: 'outside-pass' } }))
    ).toBeNull();
    expect(eatbidStateOf(ledgerRow({ outcome: { state: 'awarded', winning: null } }))).toBe(
      'unknown'
    );
    expect(eatbidStateOf(ledgerRow({ floor: null }))).toBe('unknown');
  });
});
