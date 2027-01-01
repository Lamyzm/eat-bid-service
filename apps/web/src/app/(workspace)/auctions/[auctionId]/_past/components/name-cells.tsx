/** @module 책임: 펼친 지난 낙찰의 명단 한 줄에 서는 등수, 업체 이름, 값의 글과 색이다. 누를 수 있는 명단과 읽기만 하는 명단이 함께 쓴다. 색으로만 다른 내 사업장은 소리로도 말한다. */
import { cn } from '@/shared/lib/cn';

import type { NameRow } from '../utils/round-names';

const NAME_INK: Record<NameRow['kind'], string> = {
  won: 'text-plot-won-ink',
  own: 'text-brand-strong',
  firm: 'text-ink-1',
  eatbid: 'text-plot-k2-ink',
  national: 'text-ink-2'
};

export function NameCells({
  kind,
  place,
  name,
  value
}: {
  readonly kind: NameRow['kind'];
  readonly place: string;
  readonly name: string;
  readonly value: string;
}) {
  const ink = NAME_INK[kind];
  return (
    <>
      <span
        className={cn(
          'w-6 shrink-0 text-left text-table font-semibold tracking-tight tabular-nums',
          kind === 'won' ? ink : 'text-ink-3'
        )}
      >
        {place}
      </span>
      <span className={cn('relative min-w-0 flex-1 truncate text-left font-semibold', ink)}>
        {kind === 'own' ? <span className='sr-only'>내 사업장 </span> : null}
        {name}
      </span>
      <span className={cn('shrink-0 font-bold tabular-nums', ink)}>{value}</span>
    </>
  );
}
