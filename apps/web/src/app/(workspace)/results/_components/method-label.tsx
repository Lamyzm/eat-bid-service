/** @module 책임: 값 방식의 이름을 단추와 표에 그린다. `eatbid 추천`이 한 방식과 같으면 그 방식을 작게 붙인다. */
import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { MergedName } from '@/entities/value-method/components/merged-name';

import { METHOD_NAME } from '../_utils/methods';

export function MethodLabel({
  method,
  sole
}: {
  readonly method: ValueMethod;
  readonly sole: SelectableValueMethod | null;
}) {
  return <MergedName name={METHOD_NAME[method]} sole={method === 'selected' ? sole : null} />;
}
