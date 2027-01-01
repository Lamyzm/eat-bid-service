import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { OperatorFirmLedgerRowWire, OperatorFirmLedgerV1Response } from '@/api/operator';
import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import { NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';

import {
  declineChangeText,
  declinePanelMode,
  declineStanding,
  ledgerLines,
  ledgerView,
  LEDGER_ROW_LIMIT,
  mapSearchOf,
  ourCustomerLine,
  regionShort
} from './present-firm';

const today = Temporal.PlainDate.from('2026-12-11');

const ledgerWith = (rows: readonly OperatorFirmLedgerRowWire[]) =>
  ({ rows }) as unknown as OperatorFirmLedgerV1Response;

function firmRow(input: Parameters<typeof ledgerRow>[0] = {}): OperatorFirmLedgerRowWire {
  const { businessId: _businessId, eatbid: _eatbid, own, ...rest } = ledgerRow(input);
  return {
    ...rest,
    own: own ?? { value: null, belowFloor: null, won: false },
    eatbid: { state: 'none', reason: 'not-computed' }
  };
}

describe('업체 한 곳 화면 글', () => {
  test('지역 이름은 시군구로, 시도 전체는 시도로 줄인다', () => {
    expect(regionShort('경남/김해시')).toBe('김해시');
    expect(regionShort('경남/전체')).toBe('경남');
    expect(regionShort('세종')).toBe('세종');
    expect(regionShort('경상남도 전체')).toBe('경상남도');
    expect(regionShort('창원시')).toBe('창원시');
    expect(regionShort(null)).toBeNull();
  });

  test('지도 검색은 상호와 시군구로 찾고, 상호가 없으면 링크가 없다', () => {
    expect(mapSearchOf('해들푸드', '경남/김해시')).toEqual({
      text: '해들푸드 · 김해시',
      href: `${NAVER_MAP_SEARCH_BASE}${encodeURIComponent('해들푸드 김해시')}`
    });
    expect(mapSearchOf('해들푸드', null)?.text).toBe('해들푸드');
    expect(mapSearchOf(null, '경남/김해시')).toBeNull();
  });

  test('영업 안 함의 지금 값은 바꾼 기록의 첫 줄이고, 기록이 없으면 꺼짐이다', () => {
    expect(declineStanding([])).toEqual({ kind: 'off' });
    const on = {
      declined: true as const,
      reason: '거래처 고정',
      changedAt: '2026-12-10T05:20:00Z',
      changedByPrincipalId: '3'
    };
    const off = {
      declined: false as const,
      changedAt: '2026-12-11T00:02:00Z',
      changedByPrincipalId: '3'
    };
    expect(declineStanding([on, off])).toEqual({
      kind: 'on',
      reason: '거래처 고정',
      since: on.changedAt
    });
    expect(declineStanding([off, on])).toEqual({ kind: 'off' });
    expect(declineChangeText(on, today)).toBe('12-10 14:20 켬 · 거래처 고정');
    expect(declineChangeText(off, today)).toBe('12-11 09:02 끔');
  });

  test('우리 고객 줄은 만료일을 기간 끝 하루 전 KST로 쓰고 새 고객은 만료일이 없다', () => {
    expect(
      ourCustomerLine({
        workspaceId: '12',
        name: { kind: 'operator', text: '해들푸드' },
        standing: 'active',
        endsAt: '2027-03-08T15:00:00Z'
      })
    ).toEqual({
      workspaceId: '12',
      name: '해들푸드',
      standing: '이용 중',
      expiry: '만료일 2027-03-08'
    });
    expect(
      ourCustomerLine({
        workspaceId: '5',
        name: { kind: 'unnamed' },
        standing: 'new',
        endsAt: null
      })
    ).toMatchObject({ name: '고객 5', standing: '새 고객', expiry: null });
  });

  test('장부 표는 최근 개찰 순으로 상한까지 늘어놓고 값은 소수 셋째 자리에서 버린 %로, 유찰은 낙찰 값 없이 쓴다', () => {
    const rows = Array.from({ length: LEDGER_ROW_LIMIT + 5 }, (_, index) =>
      firmRow({
        auctionId: String(index + 1),
        openedAt: Temporal.Instant.from('2026-01-05T02:00:00Z')
          .add({ hours: 24 * index })
          .toString(),
        own: { value: ledgerValue('89.6049'), belowFloor: false, won: false }
      })
    );
    const failed = firmRow({
      auctionId: '999',
      openedAt: '2026-12-10T02:00:00Z',
      outcome: { state: 'failed' },
      own: { value: ledgerValue('88.1000'), belowFloor: true, won: false }
    });
    const lines = ledgerLines([...rows, failed], today);
    expect(lines).toHaveLength(LEDGER_ROW_LIMIT);
    expect(lines[0]).toMatchObject({
      key: '999',
      opened: '12-10',
      own: '88.100%',
      winning: '–',
      result: '유찰'
    });
    expect(lines[1]).toMatchObject({ own: '89.604%', winning: '89.400%', result: '하한 위' });
  });

  test('영업 안 함 판은 켜져 있으면 사유 칸이 열려 있었어도 켜짐이고, 꺼져 있으면 사유 칸 열림으로 가른다', () => {
    const on = { kind: 'on', reason: '거래처 있음', since: '2026-12-10T05:20:00Z' } as const;
    expect(declinePanelMode(on, true)).toEqual(on);
    expect(declinePanelMode(on, false)).toEqual(on);
    expect(declinePanelMode({ kind: 'off' }, true)).toEqual({ kind: 'writing' });
    expect(declinePanelMode({ kind: 'off' }, false)).toEqual({ kind: 'off' });
  });

  test('장부 표는 장부가 아닌 답을 모두 읽지 못함으로, 줄이 없으면 빈 기간으로, 있으면 줄로 가른다', () => {
    expect(ledgerView(null, today)).toEqual({ kind: 'failed' });
    expect(ledgerView({ kind: 'forbidden' }, today)).toEqual({ kind: 'failed' });
    expect(ledgerView({ kind: 'not-found' }, today)).toEqual({ kind: 'failed' });
    const empty = ledgerWith([]);
    expect(ledgerView({ kind: 'ledger', response: empty }, today)).toEqual({
      kind: 'empty',
      response: empty
    });
    const one = ledgerWith([firmRow({ auctionId: '5' })]);
    const view = ledgerView({ kind: 'ledger', response: one }, today);
    expect(view.kind).toBe('lines');
    expect(view.kind === 'lines' ? view.lines.map((line) => line.key) : []).toEqual(['5']);
  });
});
