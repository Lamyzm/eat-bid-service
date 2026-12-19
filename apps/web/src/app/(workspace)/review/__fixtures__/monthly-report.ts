// 월별 보고 시험이 쓰는 사업장 12곳 계정 표본이다. 숫자·이름은 합성 값이며 실측이 아니다.
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import {
  ledgerRow,
  ledgerValue,
  type RowInput
} from '@/entities/auction-ledger/__fixtures__/ledger';

export const LOWEST_PRICE = {
  codeValueId: '71',
  code: '003',
  scheme: 'eat:award-method',
  label: '예정가격의 90% 이상 입찰가 중 최저가 낙찰'
} as const;

export const QUALIFIED = {
  ...LOWEST_PRICE,
  codeValueId: '72',
  code: '001',
  label: '적격심사'
} as const;

export const BUSINESS_NAMES = [
  '가온축산',
  '한빛유통',
  '산들푸드',
  '늘봄식품',
  '다온축산',
  '푸른들유통',
  '해솔미트',
  '바른찬',
  '초록뜰',
  '새벽식자재',
  '정담푸드',
  '온누리축산'
] as const;

export function reportRow(
  input: RowInput & { readonly awardMethod?: AuctionLedgerRowWire['awardMethod'] }
): AuctionLedgerRowWire {
  const { awardMethod, ...rest } = input;
  return {
    ...ledgerRow(rest),
    awardMethod: awardMethod === undefined ? LOWEST_PRICE : awardMethod
  };
}

const day = (index: number) => String((index % 27) + 1).padStart(2, '0');

/**
 * 사업장 i(1부터)는 11월에 셈할 공고 i건을 넣는다. 첫째·셋째… 공고는 내 값(89.200)으로 땄고 그때 eatbid 값(89.300)은
 * 못 딴 자리다. 둘째·넷째… 공고는 내 값(89.600)이 못 땄고 eatbid 값은 딴 자리(낙찰 89.400 아래)다. 그 밖에 사업장마다 적격심사 공고 하나와 결과 모름 공고 하나를 더 넣는다. 12번째 사업장은 eatbid 값이 없다.
 */
export function twelveBusinesses(): {
  businessId: string;
  name: string;
  rows: AuctionLedgerRowWire[];
}[] {
  return BUSINESS_NAMES.map((name, index) => {
    const businessId = String(index + 1);
    const outside = index === BUSINESS_NAMES.length - 1;
    const counted = Array.from({ length: index + 1 }, (_unused, n) => {
      const won = n % 2 === 0;
      return reportRow({
        businessId,
        auctionId: `${businessId}-${n}`,
        openedMonth: '2026-11',
        openedAt: `2026-11-${day(n)}T02:00:00Z`,
        own: won
          ? { value: ledgerValue('89.2000', '892000.00'), belowFloor: false, won: true }
          : { value: ledgerValue('89.6000', '896000.00'), belowFloor: false, won: false },
        ...(won
          ? { outcome: { state: 'awarded', winning: ledgerValue('89.2000', '892000.00') } }
          : {}),
        ...(outside ? { eatbid: { state: 'none', reason: 'outside-pass' } } : {})
      });
    });
    return {
      businessId,
      name,
      rows: [
        ...counted,
        reportRow({
          businessId,
          auctionId: `${businessId}-q`,
          openedMonth: '2026-11',
          awardMethod: QUALIFIED
        }),
        reportRow({
          businessId,
          auctionId: `${businessId}-u`,
          openedMonth: '2026-11',
          outcome: { state: 'undetermined' }
        }),
        reportRow({
          businessId,
          auctionId: `${businessId}-o`,
          openedMonth: '2026-10',
          openedAt: '2026-10-08T02:00:00Z'
        })
      ]
    };
  });
}
