/** @module 책임: 이용권이 없어 가린 값을 그린다. 고정된 자리값을 흐린 것이라 글을 읽어 짐작할 수 없고, 읽기 도구에는 까닭을 말한다. 작은 칸과 큰 값이 함께 쓴다. */
import './locked-percent.css';

export function LockedPercent({
  spoken,
  unit = ''
}: {
  /** 읽기 도구에 말할 까닭이다. */
  readonly spoken: string;
  readonly unit?: '%' | '';
}) {
  return (
    <>
      <span aria-hidden data-slot='locked-percent'>
        90.000{unit}
      </span>
      <span className='sr-only'>{spoken}</span>
    </>
  );
}
