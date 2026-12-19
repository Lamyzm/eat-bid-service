/**
 * @module 책임: 월별 보고 표의 낙찰 칸 하나(건수 위, 금액 아래 작은 회색)를 그린다. 요약 표·달별 표가 같은 칸 꼴을 쓰게 한 곳에 둔다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { TableCell } from '@/shared/ui/table';

import type { WinTally } from '@/app/(workspace)/review/_utils/report-numbers';

export function WinCell({
  tally,
  tone,
  strong = false
}: {
  readonly tally: WinTally;
  /** `ours`는 eatbid 값 열이라 파랑 글자다(부품판 숫자 뜻 색). */
  readonly tone: 'mine' | 'ours';
  /** 합계 줄은 굵게 둔다. */
  readonly strong?: boolean;
}) {
  return (
    <TableCell className={cn('leading-tight', strong && 'font-bold')}>
      <span className={cn('block', tone === 'ours' && 'font-bold text-brand-strong')}>
        {formatCount(tally.count)}건
      </span>
      <span className='block text-table font-normal text-ink-3'>{tally.amountText ?? '모름'}</span>
    </TableCell>
  );
}
