import type { DistributionView } from '../utils/distribution-view';

const counts = [
  2, 6, 11, 14, 12, 10, 9, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0
];

/** 하한선 위 0~0.30%p를 0.01%p 구간 30개로 센 김해시 크기의 표본이다. 합은 116건이고 범위 밖 4건과 더해 120건이다. */
export const SAMPLE_DISTRIBUTION: DistributionView = {
  axis: { minPp: '-0.05', maxPp: '0.30', ticksPp: ['0', '0.1', '0.2', '0.3'] },
  bins: counts.map((count, index) => ({
    fromPp: (index / 100).toFixed(2),
    toPp: ((index + 1) / 100).toFixed(2),
    count
  })),
  total: 120,
  overflowCount: 4,
  medianPp: '0.0451',
  marks: [{ gapPp: '0.032' }, { gapPp: '0.035' }, { gapPp: '-0.012' }]
};
