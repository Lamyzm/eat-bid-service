/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 접은 모습 — 고른 방식의 낙찰 건수, 비교한 공고 수, 실제 낙찰과 방식마다의 막대 — 을 그린다. */
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { MergedName } from '@/entities/value-method/components/merged-name';
import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import type { ModelView } from '../utils/present-model';
import './model.css';

export function ModelFace({ view }: { readonly view: ModelView }) {
  if (view.kind === 'no-values')
    return <EmptyFace>이 기간에는 비교할 eatbid 값이 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(view.won)}</TileNumber>
      <TileCaption>비교한 공고 {formatCount(view.compared)}</TileCaption>
      <TileFigure>
        <ul data-slot='method-bars'>
          {view.bars.map(({ key, name, sole, count, share, tone }) => (
            <li
              key={key}
              data-kept={tone === 'other' ? undefined : tone}
              className='leading-tight font-semibold'
            >
              <span>
                <MergedName name={name} sole={sole} />
              </span>
              <span className='flex items-center gap-1.5'>
                <span
                  aria-hidden
                  data-tone={tone}
                  className='h-3.5 min-w-0.5 rounded-badge'
                  style={{ width: `calc((100% - 2.25rem) * ${share})` }}
                />
                <b className='tabular-nums'>
                  {groupDigits(count)}
                  <span className='sr-only'>건</span>
                </b>
              </span>
            </li>
          ))}
        </ul>
      </TileFigure>
    </>
  );
}
