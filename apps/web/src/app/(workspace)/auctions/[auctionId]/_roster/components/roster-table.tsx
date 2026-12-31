/** @module 책임: 명단 표를 그린다. 줄을 누르면 돋보기가 그 값으로 가고(내 사업장이면 기준 사업장도 바뀐다), 돋보기를 끌면 표가 그 값의 줄로 따라온다. 돋보기 안에 든 줄은 바탕이 다르다. */
'use client';

import { memo, useLayoutEffect, useRef } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatValuePercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { FirmGo } from '@/app/(workspace)/auctions/[auctionId]/_components/firm-go';
import { RecommendedName } from '@/app/(workspace)/auctions/[auctionId]/_components/recommended-name';
import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import {
  LOOKS,
  recommendedLook,
  swatchShape
} from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { LensWindow } from '../utils/lens';
import type { LineKind, RosterLine } from '../utils/roster-lines';

const INK = {
  won: 'text-plot-won-ink',
  mine: 'text-plot-mine-ink',
  eatbid: 'text-plot-k2-ink',
  national: 'text-plot-national-ink',
  other: 'text-ink-1'
} as const satisfies Record<LineKind, string>;

/** 접힌 칸의 점과 같은 업체다. 낙찰과 내 사업장은 조금 크다. */
const DOT = {
  won: `size-2.5 rounded-full ${LOOKS.won.swatch}`,
  mine: `size-2.5 rounded-full ${LOOKS.mine.swatch}`,
  eatbid: LOOKS.eatbid.swatch,
  national: `size-2 rotate-45 ${LOOKS.national.swatch}`,
  other: `size-2 rounded-full ${LOOKS.crowd.swatch}`
} as const satisfies Record<LineKind, string>;

/** 돋보기에 선 추천의 점과 같은 모양이다. */
function recommendedDot(method: RosterLine['method']) {
  const look = recommendedLook(method);
  return cn(look.shape === 'diamond' ? 'size-2' : 'size-2.5', swatchShape(look));
}

/** 휴대폰에서는 칸 사이를 좁혀 업체 이름에 자리를 준다. */
const TIGHT = 'max-sm:*:px-1 max-sm:*:first:pl-2';

/** 돋보기 안에 든 줄이다. 마우스를 올려도 이 바탕이 남는다. */
const SEEN = 'bg-brand-weak group-hover/row:bg-brand-weak';

export function RosterTable({
  lines,
  standingId,
  look,
  follow,
  onPick
}: {
  readonly lines: readonly RosterLine[];
  readonly standingId: string | null;
  readonly look: LensWindow;
  readonly follow: boolean;
  readonly onPick: (line: RosterLine) => void;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const { center, span } = look;
  const nearest = lines.reduce(
    (best, line, index) =>
      Math.abs(line.rate.at - center) < Math.abs((lines[best]?.rate.at ?? 0) - center)
        ? index
        : best,
    0
  );
  useLayoutEffect(() => {
    const row = body.current?.children[nearest]?.getBoundingClientRect();
    const sheet = body.current?.closest('[data-slot=tile-sheet-scroll]');
    if (!follow || row === undefined || !sheet) return;
    // scrollIntoView는 바깥 화면까지 함께 밀어 내린다. 명단 판만 움직여 그 줄을 가운데에 둔다.
    const view = sheet.getBoundingClientRect();
    sheet.scrollTop += (row.top + row.bottom - view.top - view.bottom) / 2;
  }, [follow, nearest]);
  return (
    <SheetTable label='이 공고 명단'>
      <TableHeader>
        <TableRow className={TIGHT}>
          <TableHead scope='col'>순위</TableHead>
          <TableHead scope='col' className='w-full text-left'>
            업체
          </TableHead>
          <TableHead scope='col'>낙찰률</TableHead>
          <TableHead scope='col' className='hidden @lg/table:table-cell'>
            금액
          </TableHead>
          <TableHead scope='col'>낙찰과의 차이</TableHead>
          <TableHead scope='col'>
            <span className='sr-only'>업체 보기</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody ref={body}>
        {lines.map((line) => (
          <Line
            key={line.key}
            line={line}
            isStanding={line.businessId !== null && line.businessId === standingId}
            seen={Math.abs(line.rate.at - center) <= span / 2}
            onPick={onPick}
          />
        ))}
      </TableBody>
    </SheetTable>
  );
}

const Line = memo(function Line({
  line,
  isStanding,
  seen,
  onPick
}: {
  readonly line: RosterLine;
  readonly isStanding: boolean;
  readonly seen: boolean;
  readonly onPick: (line: RosterLine) => void;
}) {
  const { key, kind, place, won, name, method, party, businessId, rate, amount, gap } = line;
  const cell = seen ? SEEN : undefined;
  return (
    <TableRow className={cn('relative', TIGHT)}>
      <TableCell className={cn(cell, won ? 'font-bold text-plot-won-ink' : 'text-ink-3')}>
        {place}
      </TableCell>
      <TableHead scope='row' className={cn('max-w-0 text-left', cell)}>
        {/* 줄 어디를 눌러도 이 단추가 받는다. 업체 화살표만 그 위에 선다. */}
        <Button
          variant='ghost'
          interaction='quiet'
          className={cn(
            'h-auto max-w-full justify-start gap-2 rounded-focus p-0 text-label font-semibold hover:bg-transparent after:absolute after:inset-0 focus-visible:ring-0 focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand',
            INK[kind === 'won' ? 'other' : kind]
          )}
          aria-pressed={businessId === null ? undefined : isStanding}
          onClick={() => onPick(line)}
        >
          <span className='grid w-2.5 shrink-0 place-items-center'>
            <span
              aria-hidden
              data-flight={kind === 'eatbid' || kind === 'national' ? undefined : key}
              className={cn(DOT[kind], kind === 'eatbid' && recommendedDot(method))}
            />
          </span>
          <span className='truncate'>
            {kind === 'eatbid' ? (
              <RecommendedName sole={method} brandClassName='max-sm:hidden' />
            ) : (
              name
            )}
          </span>
        </Button>
      </TableHead>
      <TableCell className={cn('font-bold', INK[kind], cell)}>
        {formatValuePercent(rate.text)}
      </TableCell>
      <TableCell className={cn('hidden text-ink-2 @lg/table:table-cell', cell)}>
        {amount === null ? '–' : wonText(amount)}
      </TableCell>
      <TableCell className={cn('font-semibold', cell)}>{gap ?? '–'}</TableCell>
      <TableCell className={cn('pl-0', cell)}>
        <FirmGo party={party} name={name} />
      </TableCell>
    </TableRow>
  );
});
