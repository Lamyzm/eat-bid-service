/** @module 책임: 답이 올 때마다 바뀌는 건수를, 그 자리에 적힐 수 있는 가장 큰 수의 폭 안에 적는다. 적힌 수가 달라져도 옆의 단추가 움직이지 않는다(#1420). */
import type { ComponentProps } from 'react';

interface HeldCountProps extends Omit<ComponentProps<'span'>, 'children'> {
  readonly count: string;
  /** 폭은 이 글로만 정해진다. 적힌 수의 폭까지 보면 `10`이 `52`보다 넓게 그려지는 환경에서 자리가 움직인다. */
  readonly most: string;
}

export function HeldCount({ count, most, ...rest }: HeldCountProps) {
  return (
    <span {...rest} data-slot='held-count' data-most={most}>
      <span>{count}</span>
    </span>
  );
}
