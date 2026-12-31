/** @module 책임: 펼친 파란 칸의 사업장 표를 그린다. 줄을 누르면 화면의 기준 사업장이 바뀌고, 줄 안의 복사 단추는 그 사업장의 추천 금액을 복사한다. */
'use client';

import type { CSSProperties } from 'react';

import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { isFew } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import { useCopy } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-copy';
import type { OfferCell, ValueSheet } from '../utils/value-sheet';

type SheetRow = ValueSheet['rows'][number];
const digitsOf = ({ offer }: SheetRow) => (offer.kind === 'value' ? offer.digits : null);
const keyOf = (row: SheetRow) => `${row.businessId}:${digitsOf(row)}`;

/** 판이 좁으면 셈으로 나오는 열부터 뺀다. 가장 좁으면 복사도 빼고, 고른 사업장의 큰 값 옆에서 복사한다. */
const GAP = '@max-lg/table:hidden';
const AMOUNT = '@max-md/table:hidden';
const COPY = '@max-2xs/table:hidden';
/** 여덟 글자 이름이 다 선다. 그보다 좁은 판에서 줄어든 이름은 마우스를 올리면 다 보이고, 고른 사업장의 이름은 왼쪽 큰 값 위에 있다. */
const NAME = 'max-w-0 min-w-32 @max-2xl/table:w-full @max-lg/table:min-w-24 @max-md/table:min-w-21';

export function ValueTable({
  sheet: { rows, hasOffer, hasCopy },
  standingId,
  onPick
}: {
  readonly sheet: ValueSheet;
  readonly standingId: string | null;
  readonly onPick: (businessId: string) => void;
}) {
  const { copied, copy } = useCopy();
  const done = rows.find((row) => keyOf(row) === copied) ?? null;
  return (
    <div
      data-slot='value-table'
      data-few={isFew(rows.length) || undefined}
      style={{ '--rows': rows.length } as CSSProperties}
    >
      <SheetTable label='사업장마다 eatbid 추천과 넣은 값'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='max-sm:pl-2'>
              사업장
            </TableHead>
            <TableHead scope='col'>{RECOMMENDED_NAME}</TableHead>
            {hasOffer ? (
              <TableHead scope='col' className={AMOUNT}>
                금액
              </TableHead>
            ) : null}
            {hasCopy ? (
              <TableHead scope='col' className={COPY}>
                <span className='sr-only'>복사</span>
              </TableHead>
            ) : null}
            <TableHead scope='col'>넣은 값</TableHead>
            {hasOffer ? (
              <TableHead scope='col' className={GAP}>
                추천과 차이
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const { businessId, name, offer, bid, gap } = row;
            const isPicked = businessId === standingId;
            const digits = digitsOf(row);
            return (
              <TableRow key={businessId} data-picked={isPicked || undefined} className='relative'>
                <TableHead scope='row' className={cn('max-sm:pl-2', NAME)}>
                  {/* 줄 어디를 눌러도 이 단추가 받는다. 복사만 그 위에 선다. */}
                  <Button
                    variant='ghost'
                    interaction='quiet'
                    aria-pressed={isPicked}
                    className='h-auto max-w-full justify-start rounded-focus p-0 text-control font-bold text-ink-1 hover:bg-transparent after:absolute after:inset-0 focus-visible:ring-0 focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
                    onClick={() => onPick(businessId)}
                  >
                    <span className='truncate' title={name}>
                      {name}
                    </span>
                  </Button>
                </TableHead>
                <TableCell className='text-control font-bold text-plot-k2-ink'>
                  <Offer cell={offer} />
                </TableCell>
                {hasOffer ? (
                  <TableCell className={cn('text-ink-2', AMOUNT)}>
                    {offer.kind === 'value' ? offer.amount : null}
                  </TableCell>
                ) : null}
                {hasCopy ? (
                  <TableCell className={COPY}>
                    {digits === null ? null : (
                      <Button
                        variant='neutral'
                        className='relative h-7.5 min-w-13.5 rounded-chip px-2.5 text-table font-bold max-lg:h-11'
                        aria-label={`${name} 추천 복사`}
                        onClick={() => copy(digits, keyOf(row))}
                      >
                        {row === done ? '복사됨' : '복사'}
                      </Button>
                    )}
                  </TableCell>
                ) : null}
                <TableCell className='text-control font-bold text-plot-mine-ink'>{bid}</TableCell>
                {hasOffer ? <TableCell className={cn('text-ink-2', GAP)}>{gap}</TableCell> : null}
              </TableRow>
            );
          })}
        </TableBody>
      </SheetTable>
      <span role='status' className='sr-only'>
        {done === null ? null : `${done.name} 추천을 복사했어요`}
      </span>
    </div>
  );
}

function Offer({ cell }: { readonly cell: OfferCell }) {
  switch (cell.kind) {
    case 'value':
      return cell.percent;
    case 'locked':
      return (
        <span data-value-locked>
          {/* 흐린 숫자는 자리 표시일 뿐 어느 값도 아니다. 읽기 도구에는 까닭만 들린다. */}
          <span aria-hidden className='inline-block blur-xs select-none'>
            88.888%
          </span>
          <span className='sr-only'>{NO_VALUE_WORD['outside-pass']}</span>
        </span>
      );
    case 'word':
      return <span className='font-medium text-ink-3'>{cell.text}</span>;
  }
}
