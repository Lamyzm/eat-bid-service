/**
 * @module 책임: 사업장마다 이름과 값 한 줄씩 늘어놓은 목록 — `외 N곳` 단추와 좁은 폭의 값 전체 보기 단추가 여는 판의 내용 — 을 그린다.
 */
import { ModelTag } from '@/entities/bid-value-cell/components/bid-value-cell';

import type { FoldedEntry } from '../utils/present-business-values';

/** 사업장 이름과 값 한 줄씩이다. 좁은 폭의 범위 한 줄이 눌러 여는 목록이다. */
export function EntryList({ entries }: { readonly entries: readonly FoldedEntry[] }) {
  return (
    <ul className='grid max-w-80 gap-1'>
      {entries.map((entry) => (
        <li key={entry.name} className='flex min-w-0 items-baseline justify-between gap-3'>
          <span className='min-w-0 break-keep text-ink-2'>{entry.name}</span>
          <span className='inline-flex shrink-0 items-center gap-1.5'>
            <span className='font-semibold text-ink-1 tabular-nums'>{entry.text}</span>
            {entry.model === null ? null : <ModelTag name={entry.model} />}
          </span>
        </li>
      ))}
    </ul>
  );
}
