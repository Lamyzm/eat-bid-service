/** @module 책임: 값 배정 표 넷이 함께 쓰는 머리글 칸·값 칸·누르는 줄 이름·차이·결과 표지의 꼴을 소유한다. */
import { cn } from '@/shared/lib/cn';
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
        'px-3 max-md:px-2 text-table font-semibold text-ink-3',
        end && 'text-right',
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
        'h-auto justify-start rounded-focus px-0 text-control font-bold text-ink-1 after:absolute after:inset-0 hover:no-underline',
        className
      )}
      {...props}
    />
  );
}

export function SubLine({ children }: { readonly children: React.ReactNode }) {
  return <span className='block text-table font-medium text-ink-3'>{children}</span>;
}

export function ChangeText({ percent }: { readonly percent: number | null }) {
  const down = percent !== null && percent < 0;
  return <span className={cn(down && 'font-bold text-caution')}>{changeText(percent)}</span>;
}

export function WonBadge({ children }: { readonly children: React.ReactNode }) {
  return <Badge className='bg-plot-won-weak font-bold text-plot-firm'>{children}</Badge>;
}

export function ResultText({ result }: { readonly result: ResultView }) {
  return result.won ? <WonBadge>{result.text}</WonBadge> : result.text;
}
