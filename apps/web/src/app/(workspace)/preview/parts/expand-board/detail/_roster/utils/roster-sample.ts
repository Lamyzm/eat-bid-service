/** @module 책임: 명단 칸의 표본(낙찰 값과 가까운 셋, 순위 차례의 명단)을 시안 값으로 둔다. */
export const NEAR_VALUES = [
  { key: 'won', name: '샘터유통', value: '88.619' },
  { key: 'mine', name: '새봄푸드', value: '88.639' },
  { key: 'eatbid', name: 'eatbid 추천', value: '88.641' }
] as const;

export type NearKey = (typeof NEAR_VALUES)[number]['key'];

const FIRMS = [
  '샘터유통',
  '새봄푸드',
  '다솜푸드',
  '아람푸드',
  '하늘푸드',
  '온새미',
  '솔푸드',
  '해담푸드',
  '한결푸드',
  '새길푸드'
];

export const ROSTER = Array.from({ length: 24 }, (_, index) => ({
  rank: index + 1,
  name: `${FIRMS[index % FIRMS.length]}${index < FIRMS.length ? '' : ` ${Math.floor(index / FIRMS.length) + 1}호점`}`,
  value: `${88 + Math.floor((619 + index * 20) / 1000)}.${String((619 + index * 20) % 1000).padStart(3, '0')}`,
  mine: index === 1
}));
