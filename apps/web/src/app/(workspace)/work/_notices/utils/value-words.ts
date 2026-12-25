/** @module 책임: 값이 없는 까닭과 일부 사업장만 값이 있을 때의 글을 갖는다. 표와 카드가 같은 말을 쓴다. */
import { customerStateCopy } from '@eatbid/state-words';

import { formatCount } from '@/shared/lib/number-format';

import type { Rest } from './present-values';

export const NO_PASS = customerStateCopy('value.pass-waiting').label ?? '';
/** 어느 공고인지는 줄과 카드의 제목이 말하므로 표지만 쓴다. */
export const NOT_YET = customerStateCopy('value.not-yet', { schoolName: '' }).label ?? '';
/** 값을 내지 않는 공고다. 하한율 88%(`–`)와 다른 사실이다. */
export const NOT_OFFERED = '값 없음';

export function restText({ reason, count }: Rest): string {
  switch (reason) {
    case 'not-opened':
      return `${formatCount(count, '곳')}은 공고를 열면 나와요`;
    case 'not-computed':
      return `사업장 ${formatCount(count, '곳')} ${NOT_YET}`;
  }
}
