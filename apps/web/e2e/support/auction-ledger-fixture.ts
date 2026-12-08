/**
 * @module 책임: 사업장별 공고 장부 조회(getBusinessAuctionLedger) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다.
 *
 * 결과 화면은 요청 시각의 오늘(KST)을 기준으로 기간을 고르므로 표본도 응답할 때의 오늘에서 거꾸로 깐다 — 어제 개찰 셋(낙찰·하한 위·
 * 하한미달, 값 없음 까닭 둘), 사흘 전 유찰 하나, 지난 일곱 달 한 줄씩. 오늘은 개찰이 없다. 숫자는 합성 값이다.
 */
import {
  auctionLedgerV1Operations,
  auctionLedgerV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '../../src/entities/auction-ledger/__fixtures__/ledger';

const operation = auctionLedgerV1Operations.getBusinessAuctionLedger;
const LEDGER_PATH_PATTERN = new RegExp(
  `^${operation.openApiPath.replace('{businessId}', '([^/]+)')}$`
);

const DAY_MILLISECONDS = 86_400_000;
const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;

/** 오늘(KST)에서 `daysAgo`일 전 11시(KST)의 개찰 시각과 그 달이다. */
function openedBefore(daysAgo: number): {
  readonly openedAt: string;
  readonly openedMonth: string;
} {
  const kst = new Date(Date.now() + KST_OFFSET_MILLISECONDS - daysAgo * DAY_MILLISECONDS);
  const day = kst.toISOString().slice(0, 10);
  return { openedAt: `${day}T02:00:00Z`, openedMonth: day.slice(0, 7) };
}

/** 사업장 하나의 12달 장부 줄이다. 공고 상세의 기관 장부(#314)도 같은 줄을 낸다. */
export function ledgerRowsFor(businessId: string, second: boolean) {
  const base = { businessId };
  return [
    ledgerRow({
      ...base,
      auctionId: '9001',
      ...openedBefore(1),
      label: '칠산초등학교',
      title: '12월 축산물 구매',
      // 첫 사업장이 89.350으로 땄다. 낙찰 값이 그 값이어야 공고 상세 명단과 같은 공고가 된다(#314).
      outcome: { state: 'awarded', winning: ledgerValue('89.3500') },
      own: second
        ? { value: ledgerValue('89.4500'), belowFloor: false, won: false }
        : { value: ledgerValue('89.3500'), belowFloor: false, won: true }
    }),
    ledgerRow({
      ...base,
      auctionId: '9002',
      ...openedBefore(1),
      label: '김해중학교',
      title: '1월 육류 납품',
      eatbid: { state: 'none', reason: 'outside-pass' }
    }),
    ledgerRow({
      ...base,
      auctionId: '9003',
      ...openedBefore(1),
      label: '장유유치원',
      title: null,
      own: second ? null : { value: ledgerValue('88.9000'), belowFloor: true, won: false },
      eatbid: { state: 'none', reason: 'not-computed' }
    }),
    ledgerRow({
      ...base,
      auctionId: '9004',
      ...openedBefore(3),
      label: '삼계초등학교',
      outcome: { state: 'failed' }
    }),
    ...[30, 60, 90, 120, 150, 180, 210].map((daysAgo) =>
      ledgerRow({ ...base, auctionId: `95${daysAgo}`, ...openedBefore(daysAgo) })
    )
  ];
}

export function auctionLedgerResponse(request: Request): Response | undefined {
  const match = LEDGER_PATH_PATTERN.exec(new URL(request.url).pathname);
  if (match === null) return undefined;
  const businessId = decodeURIComponent(match[1] ?? '');
  // 등록 순서가 둘째인 사업장(합성 id 21)은 넣지 않은 공고가 있게 한다.
  const body = ledgerResponse(ledgerRowsFor(businessId, businessId === '21'), businessId);
  return Response.json(auctionLedgerV1ResponseSchema.parse(body));
}
