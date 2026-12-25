/** @module 책임: 접힌 `오늘 마감` — 오늘 마감하는 공고 수와 앞으로 여섯 날의 막대 — 을 그린다. 고른 날의 막대는 오늘과 함께 희다. */
import type { CSSProperties } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import { countOnDay, faceDays } from '../utils/present-days';
import '@/app/(workspace)/work/_components/short-tile.css';
import './due.css';

export function DueFace({ summary }: { readonly summary: NoticeSummary }) {
  const { today, search } = summary.filter;
  const { closingDays } = summary.facets;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(countOnDay(closingDays, today))}</TileNumber>
      <TileFigure>
        <ol aria-hidden data-slot='due-strip'>
          {faceDays(closingDays, summary.open.facets.closingDays, today).map(
            ({ day, date, ratio }) => (
              <li key={day} data-lit={day === today || day === search.day || undefined}>
                <i style={{ '--ratio': ratio } as CSSProperties} />
                <span>{date.replace(/^\d+월 /, '')}</span>
              </li>
            )
          )}
        </ol>
      </TileFigure>
    </>
  );
}
