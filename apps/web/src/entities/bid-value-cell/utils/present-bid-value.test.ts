import { describe, expect, test } from 'bun:test';

import { LONG_NAME_CELLS } from '../__fixtures__/long-business-names';
import { isNotReceiving, notReceivingLabel, presentBidValue } from './present-bid-value';

const position = {
  amount: { amount: '48213500', currency: 'KRW' as const },
  baseRelativeRate: { value: '90.1125', unit: 'percentage-points' as const }
};

describe('값 칸 표시 모델(present-bid-value)', () => {
  test('값은 기초금액 대비 % 소수 셋으로 맞추고 단위를 따로 둔다', () => {
    expect(
      presentBidValue({ state: 'value', method: 'learned', position, nationalReason: null })
    ).toEqual({ kind: 'value', number: '90.113', unit: '%', national: null });
  });

  test('전국 규칙 값만 `전국 값` 표지를 받고 까닭은 넣은 기록 건수나 첫 품목이다', () => {
    const few = presentBidValue({
      state: 'value',
      method: 'national-rule',
      position,
      nationalReason: { reason: 'few-bids', bidCount: 3 }
    });
    expect(few.kind === 'value' && few.national).toEqual({
      label: '전국 값',
      reason: '넣은 기록 3건'
    });
    const first = presentBidValue({
      state: 'value',
      method: 'national-rule',
      position,
      nationalReason: { reason: 'first-item' }
    });
    expect(first.kind === 'value' && first.national?.reason).toBe('이 품목 첫 공고');
  });

  test('넣은 기록이 0건이면 `넣은 기록 없음`, 까닭을 모르면 표지만 둔다', () => {
    const none = presentBidValue({
      state: 'value',
      method: 'national-rule',
      position,
      nationalReason: { reason: 'few-bids', bidCount: 0 }
    });
    expect(none.kind === 'value' && none.national?.reason).toBe('넣은 기록 없음');
    const unknown = presentBidValue({
      state: 'value',
      method: 'national-rule',
      position,
      nationalReason: null
    });
    expect(unknown.kind === 'value' && unknown.national).toEqual({
      label: '전국 값',
      reason: null
    });
  });

  test('서버 갈래 여섯이 화면 갈래 여섯으로 하나씩 간다(더하거나 합치지 않는다)', () => {
    const kinds = LONG_NAME_CELLS.map(({ cell }) => presentBidValue(cell).kind);
    expect(new Set(kinds)).toEqual(
      new Set(['value', 'not-computed', 'no-pass', 'not-receiving', 'out-of-area'])
    );
    expect(presentBidValue({ state: 'not-offered' })).toEqual({
      kind: 'not-offered',
      reason: '이 공고는 값을 드리지 않아요'
    });
    expect(presentBidValue({ state: 'not-receiving', reason: 'area-unset' })).toEqual({
      kind: 'not-receiving',
      reason: '이 사업장은 확인 중이에요'
    });
    expect(presentBidValue({ state: 'out-of-area' })).toEqual({
      kind: 'out-of-area',
      reason: '이 공고는 값을 드리지 않아요'
    });
    expect(presentBidValue({ state: 'not-computed' })).toEqual({
      kind: 'not-computed',
      text: '계산 전'
    });
    expect(presentBidValue({ state: 'no-pass' })).toEqual({ kind: 'no-pass', text: '이용권 없음' });
  });

  test('값 안 받는 칸은 둘이고 접은 줄 글은 곳 수를 센다', () => {
    const views = LONG_NAME_CELLS.map(({ cell }) => presentBidValue(cell));
    expect(views.filter(isNotReceiving)).toHaveLength(2);
    expect(notReceivingLabel(2)).toBe('값 안 받는 곳 2곳');
    expect(notReceivingLabel(0)).toBeNull();
  });
});
