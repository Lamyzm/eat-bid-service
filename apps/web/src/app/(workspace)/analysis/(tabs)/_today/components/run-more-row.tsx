/**
 * @module 책임: 묶음 끝 줄 `HH:MM에 받은 N건 중 M건 더 보기`를 그린다. 누르면 그 회차의 다음 줄을 받는다 — 성수기 한 회차 수백 건을 첫 화면에
 * 펴지 않는다. 받는 동안 단추는 초점을 잃지 않는 처리 중 상태다.
 */
import { LoadingButton } from '@/shared/ui/loading-button';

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
      <LoadingButton
        variant='ghost'
        size='chip'
        loading={item.loading}
        onClick={() => onExpand(item.runId)}
        className='text-ink-2 tabular-nums'
      >
        {item.text}
      </LoadingButton>
    </div>
  );
}
