/** @module 책임: 견줘 볼 값 방식을 고르는 단추 줄이다. 고른 방식은 주소에 있어 여섯 칸이 함께 바뀐다. */
'use client';

import { Segments } from '@/shared/ui/segments';

import { useMethod } from '../_hooks/use-method';
import { METHOD_NAME, METHODS } from '../_utils/methods';

const OPTIONS = METHODS.map((method) => ({ value: method, label: METHOD_NAME[method] }));

export function MethodSegments() {
  const { method, pickMethod } = useMethod();
  return <Segments label='값 방식' options={OPTIONS} value={method} onPick={pickMethod} />;
}
