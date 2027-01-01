/** @module 책임: 접힌 `사업장별 eatbid 추천` — 넣은 공고 수와 사업장마다의 막대 — 을 그린다. 막대의 아래는 넣은 공고, 위는 추천이 있는 공고다. */
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { countedNote } from '../utils/firm-note';
import type { FirmCounts } from '../utils/present-firms';
import { MarkStack } from './mark-stack';
import '@/app/(workspace)/work/_components/short-tile.css';
import './firm-face.css';

/** 막대마다 수를 적을 수 있는 사업장 수다. 넘으면 숫자끼리 닿는다. */
const NUMBERED = 10;

export function FirmFace({ firms, partial }: FirmCounts) {
  const entered = firms.reduce((sum, { counts }) => sum + counts.entered, 0);
  const hasValues = firms.some(({ counts }) => counts.entered + counts.offer > 0);
  return (
    <>
      <TileNumber size='name' unit='건'>{`넣음 ${groupDigits(entered)}`}</TileNumber>
      {partial === null ? null : <TileCaption>{countedNote(partial)}</TileCaption>}
      <TileFigure>
        {hasValues ? (
          <ol data-slot='firm-bars'>
            {firms.map(({ businessId, name, counts }) => (
              <li key={businessId}>
                <span className='sr-only'>
                  {name} 넣음 {formatCount(counts.entered)}, {RECOMMENDED_NAME}{' '}
                  {formatCount(counts.offer)}
                </span>
                {firms.length > NUMBERED ? null : <b aria-hidden>{counts.entered}</b>}
                <MarkStack counts={counts} />
              </li>
            ))}
          </ol>
        ) : null}
      </TileFigure>
    </>
  );
}
