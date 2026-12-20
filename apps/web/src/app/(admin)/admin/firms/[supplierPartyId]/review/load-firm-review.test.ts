import { describe, expect, test } from 'bun:test';

import type {
  OperatorFirmCandidate,
  OperatorFirmLedgerRead,
  OperatorFirmSearchV1Response
} from '@/api/operator/server';
import type { OperatorFirmLedgerRowWire } from '@/api/operator';
import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { loadFirmReview, type FirmReviewBoard, type FirmReviewView } from './load-firm-review';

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

/** 다시 계산한 성적 칸은 확인 대상이 없는 업체로 둔다. 그 칸의 갈래는 `present-check.test.ts`가 본다. */
const noChecks = {
  listCheckTargets: async () => ({ targets: [] }),
  readCheckScore: async (): Promise<never> => {
    throw new Error('확인 대상이 없으면 성적을 읽지 않는다');
  }
};

const base = { firmId: '7701', search: { months: null }, today: '2026-12-07' } as const;

function firmBoard(view: FirmReviewView): FirmReviewBoard {
  if (view.kind !== 'firm') throw new Error(`업체 성적 판이어야 하는데 ${view.kind}이다.`);
  return view;
}

describe('업체 성적 화면 조립', () => {
  test('운영자가 업체를 열면 그 업체 장부를 진행 중인 달을 뺀 앞 12달로 읽고 값 종류별 공고 수를 싣는다', async () => {
    const asked: unknown[] = [];
    const searched: string[] = [];
    const view = firmBoard(
      await loadFirmReview({
        ...base,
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
      })
    );
    expect(asked).toEqual([
      { supplierPartyId: '7701', fromMonth: '2025-12', throughMonth: '2026-11' }
    ]);
    expect(searched).toEqual(['9000000016']);
    expect(view.head).toMatchObject({
      name: '물금유통',
      businessNumber: '900-00-00016',
      sameNumber: [],
      sameNumberUnchecked: false
    });
    // 합계 줄과 달 줄이 어떤 값으로 셈했는지 값 종류를 따로 싣는다. 값이 계산 전인 공고는 어느 쪽에도 세지 않는다.
    expect(view.board.valueKinds).toEqual({
      report: { learned: 1, formula: 1 },
      byMonth: { '2026-10': { learned: 1, formula: 0 }, '2026-11': { learned: 0, formula: 1 } }
    });
    // 값이 계산 전인 공고도 그 업체가 넣은 공고다.
    expect(view.board.report.placed).toBe(3);
    expect(view.todayText).toBe('오늘 2026년 12월 7일 월요일');
  });

  test('달별 낙찰 기간 단추의 주소는 운영 업체 성적 화면 경로에 기본 기간을 빼고 싣는다', async () => {
    const view = firmBoard(
      await loadFirmReview({
        ...base,
        ...noChecks,
        readFirmLedger: async () => firmLedger([]),
        searchFirms: async () => ({ firms: [] })
      })
    );
    expect(view.trendOptions.map((option) => [option.href, option.selected])).toEqual([
      ['/admin/firms/7701/review?months=3', false],
      ['/admin/firms/7701/review', true],
      ['/admin/firms/7701/review?months=12', false]
    ]);
  });

  test('사업자번호 하나가 eaT 업체 둘로 이어지면 고르지 않고 둘 다 늘어놓는다', async () => {
    const view = firmBoard(
      await loadFirmReview({
        ...base,
        ...noChecks,
        readFirmLedger: async () => firmLedger([]),
        searchFirms: async () => ({
          firms: [
            candidate('7701', '2026-11-28T02:00:00Z'),
            candidate('8802', '2024-03-04T02:00:00Z'),
            { ...candidate('9903', null), businessNumber: '9000000035' }
          ]
        })
      })
    );
    expect(view.head.sameNumber.map((firm) => [firm.firmId, firm.current, firm.latest])).toEqual([
      ['7701', true, '마지막 개찰 2026년 11월 28일'],
      ['8802', false, '마지막 개찰 2024년 3월 4일']
    ]);
    // 같은 번호 업체를 누르면 그 업체의 성적 화면으로 간다.
    expect(view.head.sameNumber[1]?.href).toBe('/admin/firms/8802/review');
  });

  test('이름이 관측되지 않은 업체는 사업자번호가 이름 자리에 서고 번호를 한 번 더 쓰지 않는다', async () => {
    const ledger = firmLedger([]);
    if (ledger.kind !== 'ledger') throw new Error('장부여야 한다.');
    const view = firmBoard(
      await loadFirmReview({
        ...base,
        ...noChecks,
        readFirmLedger: async () => ({
          ...ledger,
          response: { ...ledger.response, firm: { ...FIRM, supplierLabel: null } }
        }),
        searchFirms: async () => ({ firms: [] })
      })
    );
    expect([view.head.name, view.head.businessNumber]).toEqual(['900-00-00016', null]);
  });

  test('같은 번호 업체 검색이 실패해도 업체 판은 서고, 같은 번호 업체를 확인하지 못했다고 든다', async () => {
    const view = firmBoard(
      await loadFirmReview({
        ...base,
        ...noChecks,
        readFirmLedger: async () => firmLedger([firmRow('2026-11', 'a', 'formula')]),
        searchFirms: async () => {
          throw new Error('검색 장애');
        }
      })
    );
    // 빈 목록을 "이 업체 하나뿐"으로 읽지 않게 확인하지 못한 것을 따로 든다.
    expect([view.head.sameNumber, view.head.sameNumberUnchecked]).toEqual([[], true]);
  });

  test('다시 계산한 성적의 기간 단추 주소는 업체 성적 화면 경로에 고른 달 범위를 싣는다', async () => {
    const view = firmBoard(
      await loadFirmReview({
        ...base,
        ...noChecks,
        search: { months: 3 },
        readFirmLedger: async () => firmLedger([]),
        searchFirms: async () => ({ firms: [] })
      })
    );
    expect(view.checkRange.options.map((option) => option.href)).toEqual([
      '/admin/firms/7701/review?months=3',
      '/admin/firms/7701/review?months=3&checkFrom=2024-12&checkTo=2026-11',
      '/admin/firms/7701/review?months=3&checkFrom=2023-12&checkTo=2026-11'
    ]);
  });

  test('없는 업체는 찾지 못한 상태이고 권한이 없으면 권한 없음 상태다', async () => {
    const read = (kind: 'not-found' | 'forbidden') =>
      loadFirmReview({
        ...base,
        ...noChecks,
        readFirmLedger: async (): Promise<OperatorFirmLedgerRead> => ({ kind }),
        searchFirms: async () => ({ firms: [] })
      });
    expect((await read('not-found')).kind).toBe('not-found');
    expect((await read('forbidden')).kind).toBe('forbidden');
  });
});
