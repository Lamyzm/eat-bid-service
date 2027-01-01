/** @module 책임: 공고와 값은 읽었는데 넣은 기록만 못 읽었을 때, 수를 적던 자리에서 그것을 말하고 다시 읽게 한다. */
import { customerStateCopy } from '@eatbid/state-words';

import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';

const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

export function CountsFailure({
  subject,
  onRetry
}: {
  readonly subject: string;
  readonly onRetry: () => void;
}) {
  return (
    <p role='alert' data-slot='counts-failure' className='flex flex-wrap items-center gap-x-2'>
      {customerStateCopy('cell.read-failed', { subject }).title}
      <Button
        variant='ghost'
        className='h-7 px-2 text-label text-current underline underline-offset-4 max-lg:h-11'
        onClick={onRetry}
      >
        {RETRY_LABEL}
      </Button>
    </p>
  );
}
