/**
 * @module 책임: 회차 끝 줄 `HH:MM에 받은 N건 · M건 더`를 그린다. 누르면 그 회차의 다음 줄을 받는다 — 성수기 한 회차 수백 건을 첫 화면에 펴지 않는다.
 */
import { Button } from '@/shared/ui/button';

import type { RunMoreView } from '../utils/present-today-lists';

export function RunMoreRow({
  item,
  onExpand
}: {
  readonly item: RunMoreView;
  readonly onExpand: (runId: string) => void;
}) {
  return (
    <div className='flex h-full items-center border-b border-line px-1'>
      <Button
        variant='ghost'
        size='chip'
        disabled={item.loading}
        aria-busy={item.loading || undefined}
        onClick={() => onExpand(item.runId)}
        className='text-ink-2 tabular-nums'
      >
        {item.text}
      </Button>
    </div>
  );
}
