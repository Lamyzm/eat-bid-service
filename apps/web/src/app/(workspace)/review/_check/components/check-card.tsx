/**
 * @module 책임: 다시 계산한 성적이 있을 때 그 판 — 결론 표지와 한 문장, 두 줄(eatbid 값·내 값)의 낙찰·금액·평균·낙찰 없는 달, 달별 낙찰,
 * 운영자 사실 줄 — 을 그린다(#444). 업체에 보여 줄 때는 운영자 사실 줄만 빠진다.
 */
import { VerdictMark } from '@/entities/auction-ledger/components/verdict-mark';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { hiddenWhilePresenting } from '@/app/(workspace)/review/_firm/utils/presenting';
import type { CheckCard, CheckSide } from '../utils/present-check';

function SideRow({
  label,
  side,
  max,
  months,
  tone
}: {
  readonly label: string;
  readonly side: CheckSide;
  readonly max: number;
  readonly months: number;
  readonly tone: 'ours' | 'mine';
}) {
  return (
    <tr data-slot={`check-${tone}`} className={cn('h-14', tone === 'ours' && 'bg-brand-weak/50')}>
      <th
        scope='row'
        className={cn(
          'pl-4 text-start text-body font-bold',
          tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {label}
        <span className='block text-label font-normal text-ink-2 tabular-nums'>
          평균이라면 {side.averageText}건
        </span>
      </th>
      <td aria-hidden className='px-6'>
        <span className='block h-3 overflow-hidden rounded-full bg-press'>
          <span
            className={cn('block h-full rounded-full', tone === 'ours' ? 'bg-brand' : 'bg-ink-3')}
            style={{ width: `${(side.wins / max) * 100}%` }}
          />
        </span>
      </td>
      <td
        className={cn(
          'text-end text-title font-extrabold tabular-nums',
          tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {formatCount(side.wins)}
      </td>
      <td className='text-end text-body font-bold tabular-nums'>{side.amountText}</td>
      <td className='pr-4 text-end text-label text-ink-2 tabular-nums'>
        {months}달 중 <b className='font-bold text-ink-1'>{side.emptyMonths}달</b>
      </td>
    </tr>
  );
}

function WinCell({
  cell,
  tone
}: {
  readonly cell: { readonly wins: number; readonly amountText: string } | null;
  readonly tone: 'ours' | 'mine';
}) {
  if (cell === null) return <td className='px-3 text-end text-ink-3'>값 없음</td>;
  return (
    <td className={cn('px-3 text-end tabular-nums', tone === 'ours' && 'text-brand-strong')}>
      <b>{formatCount(cell.wins)}</b>
      {cell.wins === 0 ? null : <span className='ms-2.5 text-ink-2'>{cell.amountText}</span>}
    </td>
  );
}

export function CheckCardView({ card }: { readonly card: CheckCard }) {
  const max = Math.max(card.ours.wins, card.mine.wins, 1);
  const { facts } = card;
  return (
    <>
      <div className='grid gap-2'>
        <span>
          <VerdictMark verdict={card.verdict} />
        </span>
        {card.headline === null ? null : (
          <p className='text-title font-extrabold text-balance'>{card.headline}</p>
        )}
      </div>
      <table className='w-full table-fixed border-collapse'>
        <caption className='sr-only'>{card.periodText} 다시 넣어 본 낙찰</caption>
        <colgroup>
          <col className='w-72' />
          <col />
          <col className='w-28' />
          <col className='w-36' />
          <col className='w-36' />
        </colgroup>
        <thead>
          <tr className='h-10 border-b border-line text-label font-semibold text-ink-2'>
            <th scope='col' className='pl-4 text-start font-semibold tabular-nums'>
              낙찰 · 공고 {formatCount(card.auctions)} 중
            </th>
            <td aria-hidden />
            <th scope='col' className='text-end font-semibold'>
              낙찰
            </th>
            <th scope='col' className='text-end font-semibold'>
              낙찰 금액
            </th>
            <th scope='col' className='pr-4 text-end font-semibold'>
              낙찰 없는 달
            </th>
          </tr>
        </thead>
        <tbody className='divide-y divide-line'>
          <SideRow
            label='eatbid 값'
            side={card.ours}
            max={max}
            months={card.countedMonths}
            tone='ours'
          />
          <SideRow
            label='내 값'
            side={card.mine}
            max={max}
            months={card.countedMonths}
            tone='mine'
          />
        </tbody>
      </table>
      <div className='grid gap-2'>
        <h3 className='text-body font-bold'>달별 낙찰</h3>
        <table className='w-full border-collapse text-body'>
          <thead>
            <tr className='h-10 border-b border-line text-label font-semibold text-ink-2'>
              <th scope='col' className='px-3 text-start font-semibold'>
                달
              </th>
              <th scope='col' className='px-3 text-end font-semibold'>
                내 값
              </th>
              <th scope='col' className='px-3 text-end font-semibold'>
                eatbid 값
              </th>
            </tr>
          </thead>
          <tbody className='divide-y divide-line'>
            {card.months.map((row) => (
              <tr key={row.month} className='h-11'>
                <th scope='row' className='px-3 text-start font-semibold'>
                  {row.label}
                </th>
                <WinCell cell={row.mine} tone='mine' />
                <WinCell cell={row.ours} tone='ours' />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p
        data-slot='check-facts'
        className={cn(
          'flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-3.5 text-label text-ink-2',
          hiddenWhilePresenting
        )}
      >
        <span>
          학습 값 <b className='text-ink-1 tabular-nums'>{facts.learnedMonths}달</b>
        </span>
        <span>
          계산식 값 <b className='text-ink-1 tabular-nums'>{facts.formulaMonths}달</b>
        </span>
        <span>
          영업 준비 <b className='text-ink-1'>{facts.salesText}</b>
          {facts.multiplierText === null ? null : (
            <span className='ms-1.5 tabular-nums'>{facts.multiplierText}</span>
          )}
        </span>
        <span>
          계산 <b className='text-ink-1 tabular-nums'>{facts.computedText}</b>
        </span>
        <span>
          계산 버전 <b className='text-ink-1'>{facts.calculationVersion}</b>
        </span>
      </p>
    </>
  );
}
