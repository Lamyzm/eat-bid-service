/** @module 책임: 접힌 `오늘 마감` — 오늘 마감하는 공고 수와 가까운 네 날의 막대 — 을 그린다. 막대 위에 그날의 건수를 적고, 고른 날(고르지 않았으면 오늘)을 진하게 그린다. */
import type { CSSProperties } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { countOnDay, faceDays } from '../utils/present-days';
import '@/app/(workspace)/work/_components/short-tile.css';
import './due.css';

export function DueFace({ summary }: { readonly summary: NoticeSummary }) {
  const { today, search } = summary.filter;
  const { closingDays } = summary.facets;
  const lit = search.day ?? today;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(countOnDay(closingDays, today))}</TileNumber>
      <TileFigure>
        <ol aria-hidden data-slot='due-strip'>
          {faceDays(closingDays, summary.open.facets.closingDays, today).map(
            ({ day, date, count, ratio }) => (
              <li key={day} data-lit={day === lit || undefined}>
                <b>{groupDigits(count)}</b>
                <i style={{ '--ratio': ratio } as CSSProperties} />
                <span>{date}</span>
              </li>
            )
          )}
        </ol>
      </TileFigure>
    </>
  );
}
