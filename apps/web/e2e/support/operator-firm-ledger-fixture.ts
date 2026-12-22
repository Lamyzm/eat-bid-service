/**
 * @module 책임: 운영자 업체 장부 조회(getOperatorFirmLedger) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다.
 *
 * 성적 화면이 운영자 업체 판을 그리고 '보여 주기'·인쇄가 운영 자리를 빼는지 보려고 둔다(#444). 업체는 검색 fixture와 같은 합성
 * 업체이고, 요청한 창의 달마다 공고 세 줄(학습 값 둘·계산식 값 하나)을 깐다. 숫자는 합성 값이다.
 */
import {
  operatorFirmLedgerV1Operations,
  operatorFirmLedgerV1ResponseSchema,
  type OperatorFirmLedgerRowWire
} from '@eatbid/contracts/api/v1/operator';

import { ledgerRow, ledgerValue } from '../../src/entities/auction-ledger/__fixtures__/ledger';
import { BROWSE_FIRM, OTHER_FIRM } from './operator-firms-fixture';

const operation = operatorFirmLedgerV1Operations.getOperatorFirmLedger;
const PATH_PATTERN = new RegExp(
  `^${operation.openApiPath.replace('{supplierPartyId}', '([^/]+)')}$`
);

function monthsBetween(from: string, through: string): readonly string[] {
  const months: string[] = [];
  let [year, month] = from.split('-').map(Number) as [number, number];
  const [endYear, endMonth] = through.split('-').map(Number) as [number, number];
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

function firmRow(month: string, index: number): OperatorFirmLedgerRowWire {
  const {
    businessId: _business,
    eatbid: _eatbid,
    winner: _winner,
    beforePass: _beforePass,
    own,
    ...rest
  } = ledgerRow({
    auctionId: `${month.replace('-', '')}${index}`,
    openedMonth: month,
    openedAt: `${month}-1${index}T02:00:00Z`,
    // 둘째 줄은 업체가 이겼다. 셋째 줄은 eatbid 값(89.300)이 낙찰(89.400)보다 낮아 eatbid 값이 땄다.
    own:
      index === 1
        ? { value: ledgerValue('89.3500'), belowFloor: false, won: true }
        : { value: ledgerValue('89.6000'), belowFloor: false, won: false }
  });
  if (own === null) throw new Error('업체 장부 줄은 넣은 값이 있어야 한다.');
  return {
    ...rest,
    own,
    eatbid: {
      state: 'value',
      kind: index === 0 ? 'formula' : 'learned',
      value: ledgerValue('89.3000'),
      version: index === 0 ? 'market-position-3m' : '207040fa1412'
    }
  };
}

export function operatorFirmLedgerResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const match = PATH_PATTERN.exec(url.pathname);
  if (match === null) return undefined;
  const id = decodeURIComponent(match[1] ?? '');
  const firm = [BROWSE_FIRM, OTHER_FIRM].find((each) => each.supplierPartyId === id);
  if (firm === undefined)
    return Response.json(
      {
        type: 'https://eatbid.local/problems/not-found',
        title: 'Not Found',
        status: 404,
        code: 'NOT_FOUND',
        requestId: 'fixture-firm-not-found'
      },
      { status: 404, headers: { 'content-type': 'application/problem+json' } }
    );
  const fromMonth = url.searchParams.get('fromMonth') ?? '2026-01';
  const throughMonth = url.searchParams.get('throughMonth') ?? '2026-11';
  const rows = monthsBetween(fromMonth, throughMonth).flatMap((month) =>
    [0, 1, 2].map((index) => firmRow(month, index))
  );
  return Response.json(
    operatorFirmLedgerV1ResponseSchema.parse({
      asOf: '2026-12-07T03:00:00Z',
      calculationVersion: 'auction-ledger-2',
      window: { fromMonth, throughMonth },
      basis: { roundSummaryBuildId: '9', learnedValueBuild: null },
      firm,
      counts: { rows: rows.length, awarded: rows.length, failed: 0, undetermined: 0 },
      rows
    })
  );
}
