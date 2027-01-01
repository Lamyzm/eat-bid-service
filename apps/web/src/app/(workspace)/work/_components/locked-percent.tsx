/** @module 책임: 이용권이 없어 가린 값을 그린다. 고정된 자리값을 흐린 것이라 글을 읽어 짐작할 수 없고, 읽기 도구에는 까닭을 말한다. */
import { absentText } from '../_utils/absent-text';

export function LockedPercent() {
  return (
    <>
      <span aria-hidden data-slot='locked-percent' className='blur-xs select-none'>
        90.000
      </span>
      <span className='sr-only'>{absentText('outside-pass')}</span>
    </>
  );
}
