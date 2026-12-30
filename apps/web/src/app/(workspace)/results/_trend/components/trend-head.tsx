/** @module 책임: `월별 낙찰` 표의 머리 그림 — 막대 이름과, 열마다 나란한 두 낙찰의 막대·건수 — 을 그린다. 한 그림 안의 막대는 모두 같은 공고를 센 수다. */
import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { LegendMark } from '@/shared/ui/expand-board/tile-face';

import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import type { TrendBars, TrendColumn } from '../utils/trend-series';

export function TrendLegend({
  method,
  sole,
  isPair
}: {
  readonly method: ValueMethod;
  readonly sole: SelectableValueMethod | null;
  /** 비교한 공고가 없으면 실제 낙찰 막대만 선다. */
  readonly isPair: boolean;
}) {
  return (
    <div className='grid justify-items-start gap-1 pb-7 text-ink-2'>
      {isPair ? <span>비교한 공고에서</span> : null}
      <LegendMark className='bg-tile-won'>실제 낙찰</LegendMark>
      {isPair ? (
        <LegendMark className='bg-(--eb-eatbid)'>
          <MethodLabel method={method} sole={sole} />
        </LegendMark>
      ) : null}
    </div>
  );
}

export function TrendBarsButton({
  column: { label, title },
  bars,
  methodName,
  most,
  picked,
  onPick
}: {
  readonly column: TrendColumn;
  readonly bars: TrendBars;
  readonly methodName: string;
  readonly most: number;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      aria-label={`${title} ${spoken(bars, methodName)}`}
      className='absolute inset-0 grid h-auto w-auto grid-rows-[minmax(0,1fr)_1.625rem] gap-0 rounded-row p-0 text-table hover:bg-press focus-visible:-outline-offset-2'
      onClick={onPick}
    >
      <span className='flex h-full items-end justify-center gap-0.5'>
        <BarPair bars={bars} most={most} />
      </span>
      <span className='self-center font-bold text-ink-1'>{label}</span>
    </Button>
  );
}

function spoken(bars: TrendBars, methodName: string): string {
  switch (bars.kind) {
    case 'pair': {
      const { compared, actual, replay } = bars.wins;
      return `비교한 공고 ${formatCount(compared)}에서 실제 낙찰 ${formatCount(actual)}, ${methodName} ${formatCount(replay)}`;
    }
    case 'actual':
      return `실제 낙찰 ${formatCount(bars.actual)}`;
    case 'none':
      return '비교한 공고 없음';
  }
}

function BarPair({ bars, most }: { readonly bars: TrendBars; readonly most: number }) {
  switch (bars.kind) {
    case 'pair':
      return (
        <>
          <Bar count={bars.wins.actual} most={most} className='bg-tile-won' />
          <Bar count={bars.wins.replay} most={most} className='bg-(--eb-eatbid)' />
        </>
      );
    case 'actual':
      return <Bar count={bars.actual} most={most} className='bg-tile-won' />;
    case 'none':
      return <span className='text-ink-3'>–</span>;
  }
}

function Bar({
  count,
  most,
  className
}: {
  readonly count: number;
  readonly most: number;
  readonly className: string;
}) {
  return (
    <span className='flex h-full flex-col items-center justify-end font-bold text-ink-1'>
      {groupDigits(count)}
      <span
        className={cn('mt-0.5 min-h-0.5 rounded-t-badge', className)}
        style={{ width: 'var(--bar)', height: `calc((100% - 1.5rem) * ${count / most})` }}
      />
    </span>
  );
}
