/**
 * 투찰률 그래프 시험·미리보기용 가짜 공고 장부다. 학교 값은 #281 학교 시안(진영대창초·대청중, sample-data §11)의 숫자를 그대로 옮기고,
 * 심화 분석 값은 시안의 달별 건수(지역 공고·넣은 공고·하한미달)에 맞춰 씨앗 고정 난수로 짓는다.
 */
import { Temporal } from '@eatbid/domain';

import type { RateChartInput } from '../utils/present-rate-chart';
import type { BaseRelativeRate, RateNotice } from '../utils/rate-values';

const rate = (value: string): BaseRelativeRate => ({ value, unit: 'percentage-points' });

/** [개찰일, 하한, 낙찰 투찰률, 오뚜기축산 값, 신성유통 값, 오뚜기축산 낙찰] */
type SchoolRow = readonly [string, string, string, string | null, string | null, boolean?];

const JINYEONG: readonly SchoolRow[] = [
  ['2025-03-14', '89.370', '89.434', null, null],
  ['2025-04-18', '89.086', '89.151', null, null],
  ['2025-05-09', '89.550', '89.565', null, null],
  ['2025-05-30', '89.831', '89.872', null, null],
  ['2025-06-13', '89.759', '89.808', null, null],
  ['2025-08-22', '89.187', '89.223', null, null],
  ['2025-09-19', '89.158', '89.219', null, null],
  ['2025-10-17', '89.411', '89.453', null, null],
  ['2025-11-14', '89.426', '89.483', null, null],
  ['2026-03-20', '89.150', '89.190', '89.320', '89.200'],
  ['2026-04-17', '89.400', '89.421', '89.500', null],
  ['2026-05-15', '89.620', '89.650', '89.580', '89.790'],
  ['2026-06-12', '89.050', '89.078', '89.260', '89.120'],
  ['2026-07-10', '89.770', '89.801', '89.690', null],
  ['2026-08-28', '89.210', '89.233', '89.400', '89.150'],
  ['2026-09-17', '89.300', '89.330', '89.770', '89.240'],
  ['2026-10-08', '89.050', '89.090', '88.980', null],
  ['2026-10-22', '89.900', '89.925', '90.020', '89.660'],
  ['2026-11-13', '89.540', '89.566', '89.700', '89.600'],
  ['2026-11-27', '89.120', '89.150', '89.300', '89.010'],
  ['2026-12-04', '89.268', '89.290', '89.412', '89.105']
];

const DAECHEONG: readonly SchoolRow[] = [
  ['2025-03-18', '89.349', '89.383', null, null],
  ['2025-03-28', '89.573', '89.629', null, null],
  ['2025-09-12', '89.871', '89.908', null, null],
  ['2025-10-24', '89.252', '89.291', null, null],
  ['2026-03-12', '89.820', '89.851', '89.900', '89.790'],
  ['2026-03-27', '89.480', '89.510', '89.600', null],
  ['2026-04-23', '89.730', '89.760', '89.700', '89.820'],
  ['2026-09-16', '89.650', '89.700', '89.700', null, true],
  ['2026-10-09', '89.910', '89.944', '89.980', null],
  ['2026-10-30', '89.580', '89.603', '89.520', '89.610'],
  ['2026-11-12', '89.390', '89.420', '89.450', '89.380'],
  ['2026-11-26', '89.760', '89.790', '89.810', null],
  ['2026-12-01', '90.010', '90.044', '89.950', null]
];

type Firm = 'otugi' | 'sinsung' | 'none';

function schoolNotices(
  rows: readonly SchoolRow[],
  label: string,
  firm: Firm,
  from: Temporal.PlainYearMonth
): RateNotice[] {
  return rows
    .filter(
      ([day]) =>
        Temporal.PlainYearMonth.compare(Temporal.PlainDate.from(day).toPlainYearMonth(), from) >= 0
    )
    .map(([day, floor, winning, otugi, sinsung, otugiWon], index) => {
      const mine = firm === 'otugi' ? otugi : firm === 'sinsung' ? sinsung : null;
      return {
        id: String(1000 + index),
        closedOn: Temporal.PlainDate.from(day),
        label,
        floor: rate(floor),
        winning: rate(winning),
        mine: mine === null ? null : rate(mine),
        mineWon: firm === 'otugi' && otugiWon === true
      };
    });
}

/** `from`부터 `count`달이다. */
export function monthsFrom(from: string, count: number): Temporal.PlainYearMonth[] {
  const first = Temporal.PlainYearMonth.from(from);
  return Array.from({ length: count }, (_, index) => first.add({ months: index }));
}

const RECORD_START = Temporal.PlainYearMonth.from('2025-12');

/** 학교 쓰임이다. 12달 창은 2025-12~2026-12(13칸), 24달은 2024-12~2026-12(25칸)다. */
export function schoolSample(
  school: 'jinyeong' | 'daecheong',
  firm: Firm,
  span: 12 | 24
): RateChartInput {
  const months = span === 12 ? monthsFrom('2025-12', 13) : monthsFrom('2024-12', 25);
  const rows = school === 'jinyeong' ? JINYEONG : DAECHEONG;
  const label = school === 'jinyeong' ? '진영대창초등학교' : '대청중학교';
  return {
    form: 'notice-points',
    months,
    notices: schoolNotices(rows, label, firm, months[0]!),
    recordStart: span === 24 && firm !== 'none' ? RECORD_START : null,
    noticeRowLabel: '공고'
  };
}

/** 씨앗 고정 난수(LCG)다. 같은 씨앗이면 언제나 같은 장부가 나온다. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function milliRate(value: number): BaseRelativeRate {
  const whole = Math.floor(value / 1000);
  return rate(`${whole}.${String(value - whole * 1000).padStart(3, '0')}`);
}

/** [지역 공고, 넣은 공고, 하한미달] 달마다. */
type MonthCounts = readonly [number, number, number];

const KIMHAE_OTUGI: Record<string, MonthCounts> = {
  '2026-06': [62, 41, 18],
  '2026-07': [24, 18, 8],
  '2026-08': [31, 22, 10],
  '2026-09': [55, 52, 23],
  '2026-10': [68, 64, 30],
  '2026-11': [80, 76, 33]
};

const KIMHAE_SINSUNG: Record<string, MonthCounts> = {
  '2025-12': [14, 3, 1],
  '2026-01': [9, 0, 0],
  '2026-02': [0, 0, 0],
  '2026-03': [41, 28, 12],
  '2026-04': [44, 32, 14],
  '2026-05': [52, 35, 15],
  '2026-06': [62, 38, 18],
  '2026-07': [24, 16, 8],
  '2026-08': [31, 20, 9],
  '2026-09': [55, 48, 23],
  '2026-10': [68, 60, 28],
  '2026-11': [80, 70, 33]
};

function regionNotices(counts: Record<string, MonthCounts>, seed: number): RateNotice[] {
  const next = random(seed);
  const pick = (low: number, high: number) => low + Math.floor(next() * (high - low + 1));
  return Object.entries(counts).flatMap(([month, [region, submitted, below]]) => {
    const yearMonth = Temporal.PlainYearMonth.from(month);
    return Array.from({ length: region }, (_, index): RateNotice => {
      const floor = pick(89_000, 90_500);
      const failed = next() < 0.05;
      const mine =
        index < below ? floor - pick(10, 350) : index < submitted ? floor + pick(5, 450) : null;
      return {
        id: `${month}-${index}`,
        closedOn: yearMonth.toPlainDate({ day: pick(1, yearMonth.daysInMonth) }),
        label: null,
        floor: milliRate(floor),
        winning: failed ? null : milliRate(floor + pick(5, 160)),
        mine: mine === null ? null : milliRate(mine),
        mineWon: false
      };
    });
  });
}

/** 심화 분석 쓰임이다. 김해시 오뚜기축산 3·6달, 신성유통 12달(1·2월 빈 달). */
export function analysisSample(variant: 'otugi-6' | 'otugi-3' | 'sinsung-12'): RateChartInput {
  if (variant === 'sinsung-12') {
    return {
      form: 'month-averages',
      months: monthsFrom('2025-12', 12),
      notices: regionNotices(KIMHAE_SINSUNG, 7),
      recordStart: null,
      noticeRowLabel: '지역 공고'
    };
  }
  const months = variant === 'otugi-6' ? monthsFrom('2026-06', 6) : monthsFrom('2026-09', 3);
  const first = months[0]!.toString();
  const counts = Object.fromEntries(
    Object.entries(KIMHAE_OTUGI).filter(([month]) => month >= first)
  );
  return {
    form: 'month-averages',
    months,
    notices: regionNotices(counts, 3),
    recordStart: null,
    noticeRowLabel: '지역 공고'
  };
}
