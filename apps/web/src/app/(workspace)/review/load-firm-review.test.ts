import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead } from '@/api/account/server';
import type {
  OperatorFirmCandidate,
  OperatorFirmLedgerRead,
  OperatorFirmSearchV1Response
} from '@/api/operator/server';
import type { OperatorFirmLedgerRowWire } from '@/api/operator';
import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { loadReviewPage, type ReviewView } from './load-review-page';

const FIRM = { supplierPartyId: '7701', supplierLabel: '물금유통', businessNumber: '9000000016' };

/** 사장님 장부 표본에서 사업장 id와 이용권 전 값을 떼고 값 종류를 붙인 업체 장부 줄이다. */
function firmRow(
  month: string,
  auctionId: string,
  kind: 'learned' | 'formula' | null
): OperatorFirmLedgerRowWire {
  const {
    businessId: _business,
    eatbid: _eatbid,
    own,
    ...rest
  } = ledgerRow({
    auctionId,
    openedMonth: month,
    openedAt: `${month}-10T02:00:00Z`
  });
  if (own === null) throw new Error('표본 줄은 넣은 값이 있어야 한다.');
  return {
    ...rest,
    own,
    eatbid:
      kind === null
        ? { state: 'none', reason: 'not-computed' }
        : { state: 'value', kind, value: ledgerValue('89.3000'), version: 'v' }
  };
}

function firmLedger(rows: readonly OperatorFirmLedgerRowWire[]): OperatorFirmLedgerRead {
  return {
    kind: 'ledger',
    response: {
      asOf: '2026-12-07T03:00:00Z',
      calculationVersion: 'auction-ledger-2',
      window: { fromMonth: '2025-12', throughMonth: '2026-11' },
      basis: { roundSummaryBuildId: '9', learnedValueBuild: null },
      firm: FIRM,
      counts: { rows: rows.length, awarded: rows.length, failed: 0, undetermined: 0 },
      rows: [...rows]
    }
  };
}

function candidate(supplierPartyId: string, lastOpenedAt: string | null): OperatorFirmCandidate {
  return { ...FIRM, supplierPartyId, lastOpenedAt, latestEligibilityAreas: null };
}

const noBusinesses = async (): Promise<MyBusinessesRead> => {
  throw new Error('업체 둘러보기는 내 사업장을 읽지 않는다');
};
const noLedger = async (): Promise<never> => {
  throw new Error('업체 둘러보기는 사업장 장부를 읽지 않는다');
};

/** 다시 계산한 성적 칸은 확인 대상이 없는 업체로 둔다. 그 칸의 갈래는 `present-check.test.ts`가 본다. */
const noChecks = {
  listCheckTargets: async () => ({ targets: [] }),
  readCheckScore: async (): Promise<never> => {
    throw new Error('확인 대상이 없으면 성적을 읽지 않는다');
  }
};

function firmFocus(view: ReviewView) {
  if (view.kind !== 'ready') throw new Error(`성적 화면이어야 하는데 ${view.kind}이다.`);
  return view.focus;
}

describe('성적 화면 운영자 업체 둘러보기 조립', () => {
  test('운영자가 업체를 고르면 내 사업장을 읽지 않고 그 업체 장부를 진행 중인 달을 뺀 앞 12달로 읽는다', async () => {
    const asked: unknown[] = [];
    const searched: string[] = [];
    const view = await loadReviewPage({
      search: { months: null, business: null, firm: '7701' },
      today: '2026-12-07',
      readBusinesses: noBusinesses,
      readLedger: noLedger,
      operator: {
        ...noChecks,
        readFirmLedger: async (input) => {
          asked.push(input);
          return firmLedger([
            firmRow('2026-10', 'a', 'learned'),
            firmRow('2026-11', 'b', 'formula'),
            firmRow('2026-11', 'c', null)
          ]);
        },
        searchFirms: async (q): Promise<OperatorFirmSearchV1Response> => {
          searched.push(q);
          return { firms: [candidate('7701', null)] };
        }
      }
    });
    expect(asked).toEqual([
      { supplierPartyId: '7701', fromMonth: '2025-12', throughMonth: '2026-11' }
    ]);
    expect(searched).toEqual(['9000000016']);
    const focus = firmFocus(view);
    if (focus.kind !== 'firm') throw new Error(`업체 판이어야 하는데 ${focus.kind}이다.`);
    expect(focus.head).toMatchObject({
      name: '물금유통',
      businessNumber: '900-00-00016',
      sameNumber: [],
      sameNumberUnchecked: false
    });
    // 합계 줄과 달 줄이 어떤 값으로 셈했는지 값 종류를 따로 싣는다. 값이 계산 전인 공고는 어느 쪽에도 세지 않는다.
    expect(focus.board.valueKinds).toEqual({
      report: { learned: 1, formula: 1 },
      byMonth: { '2026-10': { learned: 1, formula: 0 }, '2026-11': { learned: 0, formula: 1 } }
    });
    // 값이 계산 전인 공고도 그 업체가 넣은 공고다.
    expect(focus.board.report.placed).toBe(3);
    if (view.kind === 'ready') {
      expect(view.choices).toEqual([]);
      expect(view.trendOptions.map((option) => option.href)).toEqual([
        '/review?firm=7701&months=3',
        '/review?firm=7701',
        '/review?firm=7701&months=12'
      ]);
    }
  });

  test('사업자번호 하나가 eaT 업체 둘로 이어지면 고르지 않고 둘 다 늘어놓는다', async () => {
    const view = await loadReviewPage({
      search: { months: null, business: null, firm: '7701' },
      today: '2026-12-07',
      readBusinesses: noBusinesses,
      readLedger: noLedger,
      operator: {
        ...noChecks,
        readFirmLedger: async () => firmLedger([]),
        searchFirms: async () => ({
          firms: [
            candidate('7701', '2026-11-28T02:00:00Z'),
            candidate('8802', '2024-03-04T02:00:00Z'),
            { ...candidate('9903', null), businessNumber: '9000000035' }
          ]
        })
      }
    });
    const focus = firmFocus(view);
    if (focus.kind !== 'firm') throw new Error('업체 판이어야 한다.');
    expect(focus.head.sameNumber.map((firm) => [firm.firmId, firm.current, firm.latest])).toEqual([
      ['7701', true, '마지막 개찰 2026년 11월 28일'],
      ['8802', false, '마지막 개찰 2024년 3월 4일']
    ]);
    expect(focus.head.sameNumber[1]?.href).toBe('/review?firm=8802');
  });

  test('이름이 관측되지 않은 업체는 사업자번호가 이름 자리에 서고 번호를 한 번 더 쓰지 않는다', async () => {
    const ledger = firmLedger([]);
    if (ledger.kind !== 'ledger') throw new Error('장부여야 한다.');
    const view = await loadReviewPage({
      search: { months: null, business: null, firm: '7701' },
      today: '2026-12-07',
      readBusinesses: noBusinesses,
      readLedger: noLedger,
      operator: {
        ...noChecks,
        readFirmLedger: async () => ({
          ...ledger,
          response: { ...ledger.response, firm: { ...FIRM, supplierLabel: null } }
        }),
        searchFirms: async () => ({ firms: [] })
      }
    });
    const focus = firmFocus(view);
    if (focus.kind !== 'firm') throw new Error('업체 판이어야 한다.');
    expect([focus.head.name, focus.head.businessNumber]).toEqual(['900-00-00016', null]);
  });

  test('같은 번호 업체 검색이 실패해도 업체 판은 서고, 같은 번호 업체를 확인하지 못했다고 든다', async () => {
    const view = await loadReviewPage({
      search: { months: null, business: null, firm: '7701' },
      today: '2026-12-07',
      readBusinesses: noBusinesses,
      readLedger: noLedger,
      operator: {
        ...noChecks,
        readFirmLedger: async () => firmLedger([firmRow('2026-11', 'a', 'formula')]),
        searchFirms: async () => {
          throw new Error('검색 장애');
        }
      }
    });
    const focus = firmFocus(view);
    if (focus.kind !== 'firm') throw new Error('업체 판이어야 한다.');
    // 빈 목록을 "이 업체 하나뿐"으로 읽지 않게 확인하지 못한 것을 따로 든다.
    expect([focus.head.sameNumber, focus.head.sameNumberUnchecked]).toEqual([[], true]);
  });

  test('없는 업체 번호는 업체를 못 찾은 상태이고, 형식이 틀린 번호는 서버에 묻지 않는다', async () => {
    const asked: unknown[] = [];
    const operator = {
      ...noChecks,
      readFirmLedger: async (input: unknown): Promise<OperatorFirmLedgerRead> => {
        asked.push(input);
        return { kind: 'not-found' };
      },
      searchFirms: async () => ({ firms: [] })
    };
    const base = {
      today: '2026-12-07',
      readBusinesses: noBusinesses,
      readLedger: noLedger,
      operator
    };
    expect(
      firmFocus(
        await loadReviewPage({ ...base, search: { months: null, business: null, firm: '7701' } })
      ).kind
    ).toBe('firm-missing');
    expect(
      firmFocus(
        await loadReviewPage({
          ...base,
          search: { months: null, business: null, firm: '123-45-67890' }
        })
      ).kind
    ).toBe('firm-missing');
    expect(asked).toHaveLength(1);
  });

  test('운영자가 아니면 주소에 업체가 있어도 업체 조회를 보내지 않고 내 사업장 성적을 그린다', async () => {
    let listed = 0;
    const view = await loadReviewPage({
      search: { months: null, business: null, firm: '7701' },
      today: '2026-12-07',
      readBusinesses: async () => {
        listed += 1;
        return { kind: 'businesses', response: { businesses: [] } } as unknown as MyBusinessesRead;
      },
      readLedger: noLedger,
      operator: null
    });
    expect(listed).toBe(1);
    expect(view.kind).toBe('no-business');
  });
});
