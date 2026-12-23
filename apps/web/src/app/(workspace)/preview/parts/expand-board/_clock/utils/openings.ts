/** @module 책임: 개찰 다이얼 표본(시각마다 넣은 공고 수, 시안 11월 23일)과 시각을 270도 다이얼의 자리로 바꾸는 셈을 소유한다. */
export interface Opening {
  readonly hour: number;
  readonly count: number;
  readonly state: 'done' | 'next' | 'later';
}

export const OPENINGS: readonly Opening[] = [
  { hour: 9, count: 1, state: 'done' },
  { hour: 10, count: 8, state: 'done' },
  { hour: 11, count: 23, state: 'next' },
  { hour: 13, count: 1, state: 'later' },
  { hour: 14, count: 1, state: 'later' }
];

export const DIAL_HOURS = [8, 9, 10, 11, 12, 13, 14, 15] as const;

/** 지금 시각 10:42다. */
export const NOW_HOUR = 10.7;

const CENTER = 200;
const FIRST_HOUR = 8;
const LAST_HOUR = 15;
const SWEEP_DEGREES = 270;

export function hourAngle(hour: number): number {
  return ((hour - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR) - 0.5) * SWEEP_DEGREES;
}

/** 서버와 브라우저가 같은 글자를 내도록 소수 둘째 자리에서 자른다 — 삼각함수 끝자리는 기계마다 다를 수 있다. */
const round = (value: number) => Math.round(value * 100) / 100;

export function dialPoint(
  hour: number,
  radius: number
): { readonly x: number; readonly y: number } {
  const radians = ((hourAngle(hour) - 90) * Math.PI) / 180;
  return {
    x: round(CENTER + radius * Math.cos(radians)),
    y: round(CENTER + radius * Math.sin(radians))
  };
}

export function dialArc(from: number, to: number, radius: number): string {
  const start = dialPoint(from, radius);
  const end = dialPoint(to, radius);
  const large = hourAngle(to) - hourAngle(from) > 180 ? 1 : 0;
  return `M${start.x} ${start.y}A${radius} ${radius} 0 ${large} 1 ${end.x} ${end.y}`;
}

export const WAITING_NOTICES = [
  { school: '김해삼성초등학교', item: '육류', firms: 41, bids: ['88.639', '90.520'] },
  { school: '구산고등학교', item: '육류', firms: 38, bids: ['88.640', '90.219'] },
  { school: '범어중학교', item: '육류', firms: 52, bids: ['89.685'] },
  { school: '신어중학교', item: '육류', firms: 84, bids: ['88.639', '90.102'] },
  { school: '김해임호고등학교', item: '가금류', firms: 29, bids: ['88.641'] },
  { school: '양산제일고등학교', item: '육류', firms: 47, bids: ['89.685', '90.317'] },
  { school: '김해여자고등학교', item: '육류', firms: 63, bids: ['88.640'] },
  { school: '물금고등학교', item: '육류', firms: 44, bids: ['89.402'] },
  { school: '장유중학교', item: '가금류', firms: 31, bids: ['88.638', '90.244'] },
  { school: '삼방고등학교', item: '육류', firms: 58, bids: ['88.640', '90.800'] }
] as const;
