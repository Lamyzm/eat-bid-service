/**
 * @module 책임: 거름·찾기·고른 업체를 바꿔 새 목록을 받는 동안 앞 목록을 흐리게 보인다. 기간이나 사업장이 바뀌면 앞 숫자를 두지 않고 뼈대로 기다린다. 상자를
 * 만들지 않아(`contents`) 안쪽 배치는 감싸기 전과 같다.
 */
import type { ReactNode } from 'react';

export function Refreshing({
  active,
  children
}: {
  readonly active: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div aria-busy={active} className='contents *:transition-opacity aria-busy:*:opacity-60'>
      {children}
    </div>
  );
}
