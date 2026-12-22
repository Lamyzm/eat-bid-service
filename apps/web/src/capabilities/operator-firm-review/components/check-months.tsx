/**
 * @module 책임: 다시 계산한 성적의 달별 표 — 달마다 넣은 공고, 실제 낙찰, 모델마다 '이 값을 넣었다면 낙찰'과 합계 줄 — 를 그린다(#1041).
 * 값을 못 낸 칸은 빈칸이 아니라 '자료 없음'·'모형 없음'과 이유 한 줄이고, 공고를 넣지 않은 달은 모델 칸 대신 그 사실 한 줄이다.
 */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import type { CheckCard, CheckCell, CheckTally } from '../utils/present-check-card';

const CELL = 'px-3.5 text-end tabular-nums whitespace-nowrap';

function Win({ tally, selected }: { readonly tally: CheckTally; readonly selected: boolean }) {
  return (
    <>
      <b
        className={cn(
          tally.wins === 0 ? 'text-ink-3' : selected ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {formatCount(tally.wins)}
      </b>
      {tally.wins === 0 ? null : <span className='ms-2 text-ink-2'>{tally.amountText}</span>}
    </>
  );
}

function Cell({ cell, selected }: { readonly cell: CheckCell; readonly selected: boolean }) {
  return (
    <td className={cn(CELL, selected && 'bg-brand-weak/50')}>
      {cell.state === 'value' ? (
        <Win tally={cell} selected={selected} />
      ) : (
        <span className='inline-grid text-end leading-tight'>
          <b className='text-label text-ink-1'>{cell.label}</b>
          <span className='text-label text-ink-2'>{cell.reason}</span>
        </span>
      )}
    </td>
  );
}

export function CheckMonths({ card }: { readonly card: CheckCard }) {
  const selected = new Set(card.models.filter((line) => line.selected).map((line) => line.modelId));
  return (
    <div className='grid gap-2'>
      <h3 className='text-body font-bold'>달별 낙찰</h3>
      {/* 좁은 폭에서 표가 넘치면 옆으로 넘긴다. 넘겨도 어느 달인지 보이게 달 이름 열은 붙어 있다. */}
      <div className='overflow-x-auto'>
        <table className='w-full min-w-200 table-fixed border-collapse text-body'>
          <caption className='sr-only'>
            {card.periodText} 달별 실제 낙찰과 모델마다 이 값을 넣었다면 낙찰
          </caption>
          <colgroup>
            <col className='w-32' />
            <col className='w-24' />
          </colgroup>
          <thead>
            <tr className='h-10 border-b border-line text-label font-semibold text-ink-2'>
              <th scope='col' className='sticky start-0 bg-card px-3.5 text-start font-semibold'>
                달
              </th>
              <th scope='col' className='px-3.5 text-end font-semibold'>
                넣은 공고
              </th>
              <th scope='col' className='px-3.5 text-end font-semibold'>
                실제 낙찰
              </th>
              {card.models.map((line) => (
                <th
                  key={line.modelId}
                  scope='col'
                  className={cn(
                    'px-3.5 text-end font-semibold',
                    line.selected && 'bg-brand-weak/50 text-brand-strong'
                  )}
                >
                  {line.selected ? `${line.name} · ${card.selection.monthText} 선정` : line.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className='divide-y divide-line'>
            {card.months.map((row) => (
              <tr key={row.month} className='h-13'>
                <th
                  scope='row'
                  className='sticky start-0 bg-card px-3.5 text-start font-semibold whitespace-nowrap'
                >
                  {row.label}
                </th>
                <td className={cn(CELL, 'text-ink-2')}>{formatCount(row.auctions)}</td>
                {row.cells === null ? (
                  <td colSpan={card.models.length + 1} className='px-3.5 text-label text-ink-2'>
                    <b className='text-ink-1'>자료 없음</b> · 이 달에는 하한 90% 공고에 입찰하지
                    않았어요
                  </td>
                ) : (
                  <>
                    <td className={CELL}>
                      <Win tally={row.actual} selected={false} />
                    </td>
                    {row.cells.map((cell) => (
                      <Cell key={cell.modelId} cell={cell} selected={selected.has(cell.modelId)} />
                    ))}
                  </>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr data-slot='check-total' className='h-15 border-t-2 border-ink-1 font-extrabold'>
              <th scope='row' className='sticky start-0 bg-card px-3.5 text-start'>
                합계
              </th>
              <td className={CELL}>{formatCount(card.auctions)}</td>
              <td className={CELL}>
                <Win tally={card.actual} selected={false} />
              </td>
              {card.models.map((line) => (
                <td key={line.modelId} className={cn(CELL, line.selected && 'bg-brand-weak/50')}>
                  <Win tally={line} selected={line.selected} />
                  {line.partial === null ? null : (
                    <>
                      <span className='block text-label font-normal whitespace-normal text-ink-2'>
                        {card.placedMonths}개월 중 {line.partial.countedMonths}개월 기준
                      </span>
                      <span className='block text-label font-normal whitespace-normal text-ink-2'>
                        같은 달 실제 낙찰 {formatCount(line.partial.sameActual.wins)},{' '}
                        {line.partial.sameActual.amountText}
                      </span>
                    </>
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className='text-label text-pretty text-ink-2'>
        금액은 낙찰된 공고의 투찰 금액을 모두 더한 값이에요. 다른 업체의 투찰가와 예정가격은 그대로
        두고, 이 업체 투찰가만 모델 값으로 바꿔 다시 계산했어요.
      </p>
    </div>
  );
}
