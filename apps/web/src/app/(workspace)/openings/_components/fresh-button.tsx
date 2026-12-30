/** @module 책임: 새로 나온 결과의 수를 알리고, 누르면 그 결과를 그림에 넣는 단추다. 나타나고 사라져도 옆의 것을 밀지 않는 고정된 자리에 선다. */
import { formatCount } from '@/shared/lib/number-format';

import type { FreshResults } from '../_utils/fresh-results';
import { DarkButton } from './dark-button';

export function FreshButton({
  fresh: { kind, count },
  onClick
}: {
  readonly fresh: FreshResults;
  readonly onClick: () => void;
}) {
  return (
    <DarkButton className='h-9.5 tabular-nums max-md:h-11 max-md:shadow-panel' onClick={onClick}>
      {kind === 'redraw' ? '새 결과' : '오늘 결과'} {formatCount(count)}
    </DarkButton>
  );
}
