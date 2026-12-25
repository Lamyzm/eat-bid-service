/** @module 책임: `마지막 수집 어제 18:30` 한 줄의 모양을 그린다. 놓을 자리와 글자 크기는 부르는 칸이 정한다. */
import { FlowText } from '@/shared/ui/flow-number';

import type { LastCollected } from '../_utils/last-collected';

export function CollectedAt({ noun, at }: LastCollected) {
  return (
    <>
      {noun === null ? null : `${noun} `}마지막 수집{' '}
      <FlowText className='font-extrabold whitespace-nowrap text-tile-ink'>{at}</FlowText>
    </>
  );
}
