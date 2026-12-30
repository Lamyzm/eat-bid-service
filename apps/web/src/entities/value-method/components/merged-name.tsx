/** @module 책임: `eatbid 추천`이 한 방식과 같을 때 그 이름 뒤에 방식을 작게 붙인다. */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { SOURCE_NAME } from '../utils/selected-source';

export function MergedName({
  name,
  sole
}: {
  readonly name: string;
  /** null이면 이름만 쓴다. */
  readonly sole: SelectableValueMethod | null;
}) {
  if (sole === null) return name;
  return (
    <span data-slot='merged-name' className='whitespace-nowrap'>
      {name} <small className='text-table font-medium'>{SOURCE_NAME[sole]}</small>
    </span>
  );
}
