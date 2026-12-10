/**
 * @module 책임: 다시 계산한 성적이 있을 때 그 판 — 결론 표지와 한 문장, 두 줄(eatbid 값·내 값)의 낙찰·금액·평균·낙찰 없는 달, 달별 낙찰과
 * 합계, 운영자 사실 줄 — 을 그린다(#444). 업체에 보여 줄 때는 운영자 사실 줄만 빠진다. 달별 표의 합계 줄은 두 줄과 같은 달만 센다 —
 * eatbid 값을 내지 못한 달은 흐리게 두고 합계에 넣지 않아 상대 앞에서 두 숫자가 어긋나지 않게 한다.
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
          평균 {side.averageText}건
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
  tone,
  counted
}: {
  readonly cell: { readonly wins: number; readonly amountText: string } | null;
  readonly tone: 'ours' | 'mine';
  /** 두 줄과 합계에 센 달이다. 세지 않은 달은 흐리게 둔다. */
  readonly counted: boolean;
}) {
  if (cell === null)
    return (
      <td className='px-3 text-end text-ink-3'>
        –<span className='sr-only'>합계에 넣지 않은 달</span>
      </td>
    );
  return (
    <td
      className={cn(
        'px-3 text-end tabular-nums',
        !counted || cell.wins === 0 ? 'text-ink-3' : tone === 'ours' && 'text-brand-strong'
      )}
    >
      <b>{formatCount(cell.wins)}</b>
      {cell.wins === 0 ? null : (
        <span className={cn('ms-2.5', counted ? 'text-ink-2' : 'text-ink-3')}>
          {cell.amountText}
        </span>
      )}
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
              낙찰 · {formatCount(card.auctions)} 중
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
                eatbid 값
              </th>
              <th scope='col' className='px-3 text-end font-semibold'>
                내 값
              </th>
            </tr>
          </thead>
          <tbody className='divide-y divide-line'>
            {card.months.map((row) => (
              <tr key={row.month} data-counted={row.ours !== null} className='h-11'>
                <th
                  scope='row'
                  className={cn('px-3 text-start font-semibold', row.ours === null && 'text-ink-3')}
                >
                  {row.label}
                </th>
                <WinCell cell={row.ours} tone='ours' counted={row.ours !== null} />
                <WinCell cell={row.mine} tone='mine' counted={row.ours !== null} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr data-slot='check-total' className='h-11 border-t-2 border-ink-1 font-extrabold'>
              <th scope='row' className='px-3 text-start'>
                합계
              </th>
              <WinCell cell={card.ours} tone='ours' counted />
              <WinCell cell={card.mine} tone='mine' counted />
            </tr>
          </tfoot>
        </table>
        {card.months.some((row) => row.ours === null) ? (
          <p className='text-label text-ink-2'>
            eatbid 값이 나오지 않은 달은 합계에 넣지 않았어요.
          </p>
        ) : null}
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
