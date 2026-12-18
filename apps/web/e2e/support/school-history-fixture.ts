/**
 * @module 책임: 공고 상세 fixture의 칠산초등학교 지난 1년 낙찰 표본(공고마다 기초금액·하한율·하한·낙찰 값·참여 수·낙찰 업체가 다른 줄)을
 * 기관 장부 줄로 만든다. 사진과 시험이 실제 학교 장부처럼 들쭉날쭉한 줄을 보게 하려는 것이다. 숫자와 업체 이름은 합성이다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

const DAY_MILLISECONDS = 86_400_000;
const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;

interface PastAuction {
  readonly auctionId: string;
  readonly daysAgo: number;
  /** 개찰 시(KST)다. 같은 날 공고 둘은 시각이 다르다. */
  readonly hourKst: number;
  readonly title: string;
  readonly base: string;
  /** 하한율(%)이다. 89.100은 개찰 전 공고(9105), 90.000은 개찰 뒤 공고(9201)와 같은 하한율이다. */
  readonly floorRate: '89.100' | '90.000';
  /** 기초금액 대비 하한(%)이다. 예정가격에 따라 하한율 둘레에서 흔들린다. */
  readonly floor: string;
  /** 낙찰 값의 하한선과 차이(%p)다. null이면 유찰이다. */
  readonly gap: string | null;
  readonly bidders: number;
  readonly winner: string | null;
  /** 첫 사업장이 넣은 값의 하한선과 차이(%p)다. 넣지 않았으면 null이다. */
  readonly ownGap: string | null;
}

const HISTORY: readonly PastAuction[] = [
  {
    auctionId: '9701',
    daysAgo: 12,
    hourKst: 11,
    title: '12월 육류 납품',
    base: '18028540.00',
    floorRate: '90.000',
    floor: '90.2310',
    gap: '0.0700',
    bidders: 52,
    winner: '일맥종합유통',
    ownGap: '0.1240'
  },
  {
    auctionId: '9702',
    daysAgo: 12,
    hourKst: 14,
    title: '12월 가공식품 구매',
    base: '1991530.00',
    floorRate: '89.100',
    floor: '89.0460',
    gap: '0.5200',
    bidders: 11,
    winner: '웰팜',
    ownGap: null
  },
  {
    auctionId: '9703',
    daysAgo: 40,
    hourKst: 10,
    title: '11월 축산물 구매',
    base: '18161370.00',
    floorRate: '90.000',
    floor: '91.1030',
    gap: '0.0850',
    bidders: 54,
    winner: '주아푸드',
    ownGap: '-0.0130'
  },
  {
    auctionId: '9704',
    daysAgo: 40,
    hourKst: 15,
    title: '11월 김치류 구매',
    base: '13395800.00',
    floorRate: '89.100',
    floor: '88.9710',
    gap: '0.0440',
    bidders: 24,
    winner: '바른축산',
    ownGap: '0.2010'
  },
  {
    auctionId: '9705',
    daysAgo: 71,
    hourKst: 10,
    title: '10월 육류 납품',
    base: '19158140.00',
    floorRate: '90.000',
    floor: '90.6640',
    gap: '0.0280',
    bidders: 55,
    winner: '한주에프에스',
    ownGap: '-0.0210'
  },
  {
    auctionId: '9706',
    daysAgo: 99,
    hourKst: 11,
    title: '9월 축산물 구매',
    base: '19904950.00',
    floorRate: '89.100',
    floor: '89.8800',
    gap: '0.0250',
    bidders: 46,
    winner: '제이비에스',
    ownGap: '0.0900'
  },
  {
    auctionId: '9707',
    daysAgo: 130,
    hourKst: 10,
    title: '8월 육류 납품',
    base: '13774100.00',
    floorRate: '90.000',
    floor: '89.0900',
    gap: '0.1240',
    bidders: 45,
    winner: '모란유통',
    ownGap: null
  },
  {
    auctionId: '9708',
    daysAgo: 158,
    hourKst: 11,
    title: '7월 가금류 구매',
    base: '7789030.00',
    floorRate: '89.100',
    floor: '89.4680',
    gap: '2.0380',
    bidders: 3,
    winner: '(주)광성식품',
    ownGap: null
  },
  {
    auctionId: '9709',
    daysAgo: 189,
    hourKst: 10,
    title: '6월 육류 납품',
    base: '18100660.00',
    floorRate: '90.000',
    floor: '90.9880',
    gap: '0.0180',
    bidders: 52,
    winner: '금오유통',
    ownGap: '0.0420'
  },
  {
    auctionId: '9710',
    daysAgo: 219,
    hourKst: 14,
    title: '5월 축산물 구매',
    base: '11157430.00',
    floorRate: '89.100',
    floor: '89.1450',
    gap: '0.1670',
    bidders: 13,
    winner: '청아푸드',
    ownGap: null
  },
  {
    auctionId: '9711',
    daysAgo: 250,
    hourKst: 10,
    title: '4월 육류 납품',
    base: '8132500.00',
    floorRate: '90.000',
    floor: '90.5440',
    gap: '0.3460',
    bidders: 35,
    winner: '온미트',
    ownGap: '0.4010'
  },
  {
    auctionId: '9712',
    daysAgo: 281,
    hourKst: 11,
    title: '3월 김치류 구매',
    base: '23384690.00',
    floorRate: '89.100',
    floor: '89.5010',
    gap: '0.0690',
    bidders: 60,
    winner: '해랑에프에스',
    ownGap: null
  },
  {
    auctionId: '9713',
    daysAgo: 309,
    hourKst: 10,
    title: '2월 육류 납품',
    base: '13218470.00',
    floorRate: '90.000',
    floor: '89.8190',
    gap: null,
    bidders: 0,
    winner: null,
    ownGap: null
  },
  {
    auctionId: '9714',
    daysAgo: 338,
    hourKst: 11,
    title: '1월 축산물 구매',
    base: '16429900.00',
    floorRate: '89.100',
    floor: '89.2270',
    gap: '0.2310',
    bidders: 27,
    winner: '조은에프에스',
    ownGap: '0.2310'
  }
];

function plus(rate: string, gap: string): string {
  return (Number(rate) + Number(gap)).toFixed(4);
}

function value(rate: string, base: string) {
  return {
    rate: { value: rate, unit: 'percentage-points' as const },
    amount: {
      amount: Math.floor((Number(base) * Number(rate)) / 100).toFixed(2),
      currency: 'KRW' as const
    }
  };
}

function opened(
  daysAgo: number,
  hourKst: number
): { readonly openedAt: string; readonly openedMonth: string } {
  const day = new Date(Date.now() + KST_OFFSET_MILLISECONDS - daysAgo * DAY_MILLISECONDS)
    .toISOString()
    .slice(0, 10);
  return {
    openedAt: `${day}T${String(hourKst - 9).padStart(2, '0')}:00:00Z`,
    openedMonth: day.slice(0, 7)
  };
}

/** 사업장 하나의 지난 1년 이 학교 장부 줄이다. 넣은 값은 첫 사업장(`first`)만 갖는다. */
export function schoolHistoryRows(
  businessId: string,
  first: boolean
): readonly AuctionLedgerRowWire[] {
  return HISTORY.map((auction) => {
    const winning = auction.gap === null ? null : plus(auction.floor, auction.gap);
    const own = first && auction.ownGap !== null ? plus(auction.floor, auction.ownGap) : null;
    return {
      auctionId: auction.auctionId,
      businessId,
      ...opened(auction.daysAgo, auction.hourKst),
      organization: { organizationId: '41', label: '칠산초등학교' },
      displayBidNo: null,
      title: auction.title,
      baseAmount: { amount: auction.base, currency: 'KRW' },
      floorRate: { value: auction.floorRate, unit: 'percentage-points' },
      floor: value(auction.floor, auction.base),
      bidderCount: auction.bidders,
      outcome:
        winning === null
          ? { state: 'failed' }
          : { state: 'awarded', winning: value(winning, auction.base) },
      own:
        own === null
          ? null
          : {
              value: value(own, auction.base),
              belowFloor: Number(own) < Number(auction.floor),
              won: false
            },
      eatbid: { state: 'none', reason: 'outside-pass' },
      winner: winning === null ? null : { name: auction.winner }
    };
  });
}
