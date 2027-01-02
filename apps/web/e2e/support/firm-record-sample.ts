/**
 * @module 책임: 투찰 기록 한 장의 표본 수치를 짓는다. 달별 수의 합이 합계와 맞고, 바로 다음 순위 공고의 비율과 금액이 서로 맞는다.
 *
 * 업체, 학교, 공고, 번호, 수치는 모두 지어낸 것이다.
 */
import type { FirmRecordV1Response } from '@eatbid/contracts/api/v1/firm-records';

/** 달마다 [낙찰, 하한선 위, 하한미달, 참여 업체 평균]이다. */
const MONTHS = [
  [0, 64, 30, '0.6'],
  [2, 70, 190, '1.5'],
  [1, 205, 52, '1.4'],
  [2, 180, 66, '1.6'],
  [1, 98, 170, '1.3'],
  [3, 92, 150, '1.5'],
  [0, 22, 18, '0.2'],
  [0, 110, 168, '1.4'],
  [1, 96, 180, '1.5'],
  [0, 88, 196, '1.6'],
  [0, 210, 40, '1.3'],
  [0, 20, 24, '0.3']
] as const;

/** 2026년 5월부터 11월까지 [견준 공고, 실제 낙찰, eatbid 값의 낙찰]이다. */
const COMPARED = [
  [180, 1, 1],
  [170, 2, 4],
  [25, 0, 0],
  [190, 0, 3],
  [200, 1, 0],
  [205, 0, 2],
  [190, 0, 1]
] as const;

/** [개찰일, 학교, 공고명, 참여, 기초금액, 낙찰 금액, 넣은 금액]이다. 금액은 원이다. */
const CLOSE = [
  [
    '2026-01-14',
    '예시초등학교',
    '2026학년도 1~2월 예시초등학교 급식 식재료(육류) 구매 견적제출 안내 공고',
    152,
    5_904_600,
    5_348_100,
    5_348_200
  ],
  [
    '2026-10-21',
    '예시중학교',
    '2026년 11월 예시중학교 학교급식용 육류 구매',
    198,
    6_306_500,
    5_655_000,
    5_655_100
  ],
  [
    '2026-03-24',
    '예시유치원',
    '2026년 4월 예시유치원 급식 육류 구입 소액수의 견적제출 안내 공고',
    161,
    4_024_000,
    3_656_250,
    3_656_400
  ],
  [
    '2026-04-22',
    '보기초등학교',
    '2026년 5월 보기초등학교 급식 식재료(육류) 구매',
    174,
    7_120_000,
    6_466_300,
    6_466_610
  ],
  [
    '2026-09-23',
    '보기중학교',
    '2026년 10월 보기중학교 급식용 육류 구매 소액수의 견적',
    187,
    8_450_000,
    7_650_420,
    7_650_900
  ],
  [
    '2026-06-24',
    '보기고등학교',
    '2026년 7월 보기고등학교 급식 식재료(육류) 구매',
    166,
    9_870_000,
    8_921_300,
    8_922_240
  ],
  [
    '2026-08-26',
    '견본초등학교',
    '2026년 9월 견본초등학교 급식 육류 구매 견적제출 안내 공고',
    203,
    5_210_000,
    4_709_800,
    4_711_500
  ],
  [
    '2026-05-20',
    '견본중학교',
    '2026년 6월 견본중학교 급식용 육류 구매',
    179,
    6_640_000,
    6_010_100,
    6_014_500
  ],
  [
    '2026-11-18',
    '견본유치원',
    '2026년 12월 견본유치원 급식 육류 구입',
    121,
    2_380_000,
    2_152_700,
    2_152_700
  ]
] as const;

const sumOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
const won = (amount: number) => ({ amount: `${amount}.00`, currency: 'KRW' as const });
const percent = (amount: number, base: number) => ((amount / base) * 100).toFixed(4);

const nextRanks = CLOSE.map(
  ([openedOn, organizationLabel, title, rosterSize, base, awarded, own]) => {
    const ownRate = percent(own, base);
    const awardedRate = percent(awarded, base);
    return {
      openedOn,
      organizationLabel,
      title,
      rosterSize,
      ownAmount: won(own),
      awardedAmount: won(awarded),
      gapAmount: won(own - awarded),
      ownRate: { value: ownRate, unit: 'percentage-points' as const },
      awardedRate: { value: awardedRate, unit: 'percentage-points' as const },
      gapRate: {
        value: (Number(ownRate) - Number(awardedRate)).toFixed(4),
        unit: 'percentage-points' as const
      }
    };
  }
);

const awardedCount = sumOf(MONTHS.map(([awarded]) => awarded));
const belowFloorCount = sumOf(MONTHS.map(([, , below]) => below));

export const firmRecordOf = (name: string | null): FirmRecordV1Response =>
  ({
    firm: { name, maskedBusinessNumber: '900-00-***16' },
    contactPhoneNumber: '010-0000-0000',
    record: {
      status: 'recorded',
      period: { fromKst: '2026-01-01', throughKst: '2026-12-31' },
      totals: {
        bidCount: sumOf(MONTHS.flatMap(([awarded, above, below]) => [awarded, above, below])),
        awardedCount,
        belowFloorCount,
        averageAwardCount: '14.2',
        nextRankCount: nextRanks.length,
        awardedAmount: won(96_214_000)
      },
      months: MONTHS.map(([awarded, above, below, average], index) => ({
        month: `2026-${String(index + 1).padStart(2, '0')}`,
        bidCount: awarded + above + below,
        awardedCount: awarded,
        belowFloorCount: below,
        averageAwardCount: average
      })),
      nextRanks,
      comparison: {
        status: 'compared',
        total: {
          comparedBidCount: sumOf(COMPARED.map(([bids]) => bids)),
          actualAwardCount: sumOf(COMPARED.map(([, actual]) => actual)),
          eatbidAwardCount: sumOf(COMPARED.map(([, , eatbid]) => eatbid))
        },
        months: COMPARED.map(([comparedBidCount, actualAwardCount, eatbidAwardCount], index) => ({
          month: `2026-${String(index + 5).padStart(2, '0')}`,
          comparedBidCount,
          actualAwardCount,
          eatbidAwardCount
        }))
      }
    }
  }) satisfies FirmRecordV1Response;
