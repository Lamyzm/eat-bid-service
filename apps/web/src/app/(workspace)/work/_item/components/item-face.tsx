/** @module 책임: 접힌 `품목` — 고른 품목의 이름과 건수가 많은 품목의 막대 — 을 그린다. 칸 높이에 들어가는 줄만 보인다. */
import type { CSSProperties } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import { itemBars, itemFaceName, pickedFirst } from '../utils/present-items';
import './item.css';

export function ItemFace({ summary }: { readonly summary: NoticeSummary }) {
  const picked = summary.filter.items.picked;
  return (
    <>
      <TileNumber size='name'>{itemFaceName(picked)}</TileNumber>
      <TileFigure>
        <TileList>
          {pickedFirst(itemBars(summary.facets, picked)).map(
            ({ item, count, ratio, picked: lit }) => (
              <li key={item} data-slot='item-line' data-lit={lit || undefined}>
                <span>{item}</span>
                <i aria-hidden style={{ '--ratio': ratio } as CSSProperties} />
                <b>{groupDigits(count)}</b>
              </li>
            )
          )}
        </TileList>
      </TileFigure>
    </>
  );
}
