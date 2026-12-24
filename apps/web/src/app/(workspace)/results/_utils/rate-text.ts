/** @module 책임: 하한율을 읽기 좋은 글로 바꾼다. 하한율은 대개 정수라 소수 끝의 0을 떼고 적는다. */
import { formatPercent } from '@/shared/lib/number-format';

/** `88.000` → `하한율 88%`, `87.7450` → `하한율 87.745%`. 정수의 0은 떼지 않는다. */
export function floorRateText(rate: string): string {
  return `하한율 ${formatPercent(rate.replace(/(\.\d*?)0+$/u, '$1').replace(/\.$/u, ''))}`;
}
