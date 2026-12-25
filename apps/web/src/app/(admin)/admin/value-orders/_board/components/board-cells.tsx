/** @module 책임: 값 배정 표 넷이 함께 쓰는 머리글 칸·값 칸·누르는 줄 이름·차이·결과 표지의 꼴을 소유한다. */
import type { OperatorValueOrderExpectation } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { TableCell, TableHead } from '@/shared/ui/table';

import { changeText, type ResultView } from '../utils/present-value-orders';

interface CellProps {
  readonly end?: boolean;
  readonly className?: string;
  readonly children: React.ReactNode;
}

export function HeadCell({ end = false, className, children }: CellProps) {
  return (
    <TableHead
      scope='col'
      className={cn(
        'px-3 max-md:px-2 text-table font-semibold text-ink-3 max-lg:whitespace-normal',
        end && 'text-right',
        className
      )}
    >
      {children}
    </TableHead>
  );
}

/** 줄의 이름 칸이다. 낭독기가 숫자 칸을 옮겨 다닐 때 어느 줄인지 읽는다. */
export function NameCell({ className, children }: Omit<CellProps, 'end'>) {
  return (
    <TableHead
      scope='row'
      className={cn(
        'h-auto px-3 py-2 max-md:px-2 text-control font-normal text-ink-1 max-lg:whitespace-normal',
        className
      )}
    >
      {children}
    </TableHead>
  );
}

export function ValueCell({ end = false, className, children }: CellProps) {
  return (
    <TableCell
      className={cn(
        'px-3 max-md:px-2 text-control text-ink-1',
        end && 'text-right tabular-nums',
        className
      )}
    >
      {children}
    </TableCell>
  );
}

/** 좁은 창에서 숨기는 열이다. */
export const WIDE_ONLY = 'max-lg:hidden';

/** 줄 어디를 눌러도 이 단추가 눌린다. 단추의 누르는 자리를 줄 전체로 넓혀, 줄에 따로 click을 달지 않는다. */
export const ROW_CLASS = 'relative h-14.5 cursor-pointer border-line';

export function RowButton({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'className'> & {
  readonly className?: string;
}) {
  return (
    <Button
      variant='link'
      className={cn(
        'h-auto justify-start text-left max-lg:whitespace-normal rounded-focus px-0 text-control font-bold text-ink-1 after:absolute after:inset-0 hover:no-underline',
        className
      )}
      {...props}
    />
  );
}

export function SubLine({ children }: { readonly children: React.ReactNode }) {
  return <span className='block text-table font-medium text-ink-3'>{children}</span>;
}

/** 평균 증감이다. 저장한 예상 낙찰이 없어 뺀 값이 있으면 몇 건으로 계산했는지 함께 적는다. */
export function AverageChange({
  expectation
}: {
  readonly expectation: OperatorValueOrderExpectation;
}) {
  const { changePercent, comparedCount, missingCount } = expectation;
  return (
    <>
      <ChangeText percent={changePercent} />
      {missingCount === 0 || comparedCount === 0 ? null : (
        <SubLine>{formatCount(comparedCount)} 평균</SubLine>
      )}
    </>
  );
}

export function ChangeText({ percent }: { readonly percent: number | null }) {
  const down = percent !== null && percent < 0;
  return <span className={cn(down && 'font-bold text-caution')}>{changeText(percent)}</span>;
}

export function WonBadge({ children }: { readonly children: React.ReactNode }) {
  return <Badge className='bg-plot-won-weak font-bold text-plot-firm'>{children}</Badge>;
}

export function ResultText({ result }: { readonly result: ResultView }) {
  if (!result.won) return result.text;
  return (
    <WonBadge>
      <span>
        {/* 좁은 창에서는 상호가 표를 넓혀 뺀다. 누가 낙찰받았는지는 펼치면 보인다. */}
        {result.winner === undefined ? null : <span className={WIDE_ONLY}>{result.winner} </span>}
        {result.text}
      </span>
    </WonBadge>
  );
}
