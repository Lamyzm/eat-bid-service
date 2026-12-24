/** @module 책임: 값 방식의 도형 하나를 SVG 안에 그린다. 하한보다 낮은 값은 속을 비운다. */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';

import { METHOD_PATH } from '../_utils/method-path';

export function MethodShape({
  method,
  hollow = false
}: {
  readonly method: ValueMethod;
  /** 하한보다 낮은 값이다. */
  readonly hollow?: boolean;
}) {
  return (
    <path
      d={METHOD_PATH[method]}
      strokeWidth={2}
      strokeLinejoin='round'
      className={cn('stroke-(--eb-eatbid)', hollow ? 'fill-panel' : 'fill-(--eb-eatbid)')}
    />
  );
}
