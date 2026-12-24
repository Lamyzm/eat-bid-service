/**
 * @module 책임: 앞 숫자를 그대로 둔 채 새 숫자를 받는 동안(사업장을 바꾼 직후) 그 자리를 흐리게 보인다. 기본 칸과 펼친 칸이 같은 모습으로 기다린다. 상자를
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
