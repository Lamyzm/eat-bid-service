/** @module 책임: 칸 안의 한 자리 — 넣은 기록으로 세던 수, 휴대폰의 사업장 이름 — 만 못 읽었을 때 그 자리에서 말하고 다시 읽게 한다. */
import { customerStateCopy } from '@eatbid/state-words';

import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';

const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

export function CellFailure({
  subject,
  onRetry
}: {
  readonly subject: string;
  readonly onRetry: () => void;
}) {
  return (
    <p role='alert' data-slot='cell-failure' className='flex flex-wrap items-center gap-x-2'>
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
