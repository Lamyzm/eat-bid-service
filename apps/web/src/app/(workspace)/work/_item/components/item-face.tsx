/** @module 책임: 접힌 `품목` — 고른 품목의 이름과 품목마다의 건수 막대 — 을 그린다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { FaceBars } from '@/app/(workspace)/work/_components/face-bars';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { itemFaceName, itemLines } from '../utils/present-items';

export function ItemFace({ summary }: { readonly summary: NoticeSummary }) {
  const { items } = summary.filter;
  return (
    <>
      <TileNumber size='name'>{itemFaceName(items.picked)}</TileNumber>
      <TileFigure>
        <FaceBars
          bars={itemLines(summary.facets, items).map(({ name, count, ratio, picked }) => ({
            key: name,
            name,
            count: groupDigits(count),
            ratio,
            isOff: !picked
          }))}
        />
      </TileFigure>
    </>
  );
}
