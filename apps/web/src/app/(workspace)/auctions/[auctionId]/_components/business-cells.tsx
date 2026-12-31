/**
 * @module 책임: 내 사업장을 칸으로 세운다. 칸을 누르면 화면의 기준 사업장이 바뀌고, 칸 안의 복사 단추는 그 사업장의 추천 금액을 복사한다. 열 곳을 넘으면 마지막 칸이
 * 나머지를 편다.
 */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useCopy } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-copy';
import { cellPage, isFew, type BusinessCell } from '../_utils/business-cells';
import { BusinessButton, CELL_BUTTON } from './business-button';
import './business-cells.css';

export function BusinessCells({
  cells,
  standingId,
  label,
  words,
  tally,
  onPick,
  onMore
}: {
  readonly cells: readonly BusinessCell[];
  readonly standingId: string | null;
  /** 칸 묶음의 이름이다. 칸마다 숫자만 들리므로 무엇의 숫자인지 여기서 말한다. */
  readonly label: string;
  /** 칸의 숫자가 무엇인지다(`eatbid 추천`, `넣은 값`). */
  readonly words: ReactNode;
  /** 오른쪽 끝의 수다(`넣음 9곳`). */
  readonly tally: string | null;
  readonly onPick: (businessId: string) => void;
  readonly onMore: () => void;
}) {
  const { copied, copy } = useCopy();
  const { shown, rest } = cellPage(cells, standingId);
  const keyOf = ({ businessId, copy: money }: BusinessCell) => `${businessId}:${money?.digits}`;
  const done = cells.find((cell) => keyOf(cell) === copied) ?? null;
  return (
    <div data-slot='notice-side'>
      <div data-slot='cells-head' data-said={done === null ? undefined : ''}>
        <h3>사업장 {formatCount(cells.length, '곳')}</h3>
        {words}
        <span data-slot='cells-tally'>{tally}</span>
        <p role='status' data-slot='cells-said'>
          {done === null ? null : (
            <>
              <span>{done.name} </span>
              추천 {done.copy?.text}을 복사했어요
            </>
          )}
        </p>
      </div>
      <div
        role='group'
        aria-label={label}
        data-slot='business-cells'
        data-few={isFew(cells.length) || undefined}
      >
        {shown.map((cell) => (
          <BusinessButton
            key={cell.businessId}
            cell={cell}
            isPicked={cell.businessId === standingId}
            isCopied={cell === done}
            onPick={onPick}
            onCopy={(digits) => copy(digits, keyOf(cell))}
          />
        ))}
        {rest === 0 ? null : (
          <div data-slot='business-cell'>
            <Button variant='ghost' interaction='quiet' className={CELL_BUTTON} onClick={onMore}>
              <span data-slot='cell-face'>
                <span data-slot='cell-name'>나머지</span>
                <span data-slot='cell-value'>
                  <b>{formatCount(rest, '곳')}</b>
                  <Icons.chevronRight aria-hidden className='size-4 self-center' />
                </span>
              </span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
