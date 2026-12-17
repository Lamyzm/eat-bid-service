/**
 * @module 책임: 다시 계산한 성적이 있을 때 그 판의 위쪽 — 결론 표지와 한 문장, 실제 낙찰과 모델마다 '이 값을 넣었다면 낙찰' 한 줄(사장님 정본 문구, #1049), 이번 달
 * 선정 근거 — 과 아래 달별 표, 운영자 사실 줄을 그린다(#444, #1041). 업체에 보여 줄 때는 운영자 사실 줄만 빠진다.
 */
import { VerdictMark } from '@/entities/auction-ledger/components/verdict-mark';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { hiddenWhilePresenting } from '@/app/(workspace)/review/_firm/utils/presenting';
import type { CheckCard, CheckModelLine, CheckTally } from '../utils/present-check-card';
import { CheckMonths } from './check-months';

function Line({
  name,
  kind,
  desc,
  selected,
  selectionMonth,
  tally,
  cover,
  lead,
  max
}: {
  readonly name: string;
  readonly kind: string | null;
  readonly desc: string | null;
  readonly selected: boolean;
  readonly selectionMonth: string;
  readonly tally: CheckTally;
  readonly cover: string;
  /** 건수 위의 작은 머리말이다. 모델 줄은 정본 문구 '이 값을 넣었다면 낙찰'이다. */
  readonly lead: string | null;
  readonly max: number;
}) {
  return (
    <tr
      data-slot='check-line'
      data-selected={selected}
      className={cn('h-16', selected && 'bg-brand-weak/50')}
    >
      <th scope='row' className='py-3 ps-4 text-start font-normal'>
        <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
          <b className={cn('text-body font-bold', selected ? 'text-brand-strong' : 'text-ink-1')}>
            {name}
          </b>
          {kind === null ? null : <span className='text-label text-ink-2'>{kind}</span>}
          {selected ? (
            <span className='rounded-chip bg-card px-2 py-0.5 text-label font-bold text-brand-strong'>
              {selectionMonth} 선정
            </span>
          ) : null}
        </span>
        {desc === null ? null : <span className='block text-label text-ink-2'>{desc}</span>}
      </th>
      <td aria-hidden className='hidden px-6 sm:table-cell'>
        <span className='block h-2.5 overflow-hidden rounded-full bg-press'>
          <span
            className={cn('block h-full rounded-full', selected ? 'bg-brand' : 'bg-ink-3')}
            style={{ width: `${(tally.wins / max) * 100}%` }}
          />
        </span>
      </td>
      <td
        className={cn(
          'px-3 text-end text-title font-extrabold tabular-nums',
          selected ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {lead === null ? null : (
          <span className='block text-label font-semibold text-ink-2'>{lead}</span>
        )}
        {formatCount(tally.wins)}
      </td>
      <td className='pe-4 text-end tabular-nums'>
        <b className='block text-body font-bold whitespace-nowrap'>{tally.amountText}</b>
        <span className='block text-label text-ink-2'>{cover}</span>
      </td>
    </tr>
  );
}

function coverText(line: CheckModelLine, placedMonths: number): string {
  if (line.partial === null) return `입찰한 ${placedMonths}개월 전부`;
  const same = line.partial.sameActual;
  return `${placedMonths}개월 중 ${line.partial.countedMonths}개월 기준 · 같은 달 실제 낙찰 ${formatCount(same.wins)}`;
}

export function CheckCardView({ card }: { readonly card: CheckCard }) {
  const max = Math.max(card.actual.wins, ...card.models.map((line) => line.wins), 1);
  const { facts, selection } = card;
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
      <div className='grid gap-3'>
        <h3 className='text-body font-bold tabular-nums'>
          이 업체가 입찰한 공고 {formatCount(card.auctions)}으로 다시 계산했어요
        </h3>
        <div className='overflow-hidden rounded-panel ring-1 ring-line'>
          <table className='w-full border-collapse sm:table-fixed'>
            <caption className='sr-only'>
              {card.periodText} 실제 낙찰과 모델마다 이 값을 넣었다면 낙찰
            </caption>
            <colgroup>
              <col className='sm:w-5/12' />
              <col className='hidden sm:table-column' />
              <col className='sm:w-40' />
              <col className='sm:w-80' />
            </colgroup>
            {/* 머리글은 표 흐름 안에 두고 글자만 가린다. thead째 sr-only로 빼면 scope 연결이 끊긴다. */}
            <thead>
              <tr className='h-0'>
                <th scope='col' className='p-0'>
                  <span className='sr-only'>값</span>
                </th>
                <th scope='col' className='hidden p-0 sm:table-cell'>
                  <span className='sr-only'>견줌 막대</span>
                </th>
                <th scope='col' className='p-0'>
                  <span className='sr-only'>낙찰</span>
                </th>
                <th scope='col' className='p-0'>
                  <span className='sr-only'>낙찰 금액</span>
                </th>
              </tr>
            </thead>
            <tbody className='divide-y divide-line'>
              <Line
                name='실제 낙찰'
                kind={null}
                desc='이 업체가 실제로 쓴 투찰가로 낙찰된 공고'
                selected={false}
                selectionMonth={selection.monthText}
                tally={card.actual}
                cover={`입찰한 ${card.placedMonths}개월`}
                lead={null}
                max={max}
              />
              {card.models.map((line) => (
                <Line
                  key={line.modelId}
                  name={line.name}
                  kind={line.kind}
                  desc={line.desc}
                  selected={line.selected}
                  selectionMonth={selection.monthText}
                  tally={line}
                  cover={coverText(line, card.placedMonths)}
                  lead='이 값을 넣었다면 낙찰'
                  max={max}
                />
              ))}
            </tbody>
          </table>
        </div>
        <p className='text-label text-pretty text-ink-2'>
          모델 줄의 숫자는 &apos;이 값을 넣었다면 낙찰&apos;로 센 건수와 금액이에요. 다른 업체의
          투찰가와 예정가격은 그대로 두고 이 업체 투찰가만 바꿨어요. 자료나 모형이 없는 달은 그 모델
          합계에서 뺐어요.
        </p>
        <p data-slot='check-selection' className='text-label text-pretty text-ink-2'>
          <b className='text-ink-1'>
            {selection.monthText} 선정 모델은 {selection.name}예요.
          </b>{' '}
          {selection.fewRecords
            ? `지난 6개월(${selection.windowText}) 기록이 적어 전국 성적이 가장 좋은 ${selection.name}로 정했어요.`
            : `지난 6개월(${selection.windowText}) 다시 계산한 낙찰은 ${selection.windowWinsText}이에요.`}
        </p>
      </div>
      <CheckMonths card={card} />
      <p
        data-slot='check-facts'
        className={cn(
          'flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-3.5 text-label text-ink-2',
          hiddenWhilePresenting
        )}
      >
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
        <span>
          이달 모델 선정 기준 <b className='text-ink-1'>{facts.ruleVersion}</b>
        </span>
      </p>
    </>
  );
}
