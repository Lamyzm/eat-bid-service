/** @module 책임: 접힌 전국 현황판 — 새 공고와 결과의 전국 건수, 시도마다 소식 수를 적은 큰 지도 — 을 그린다. */
import type { IntakeRegionsV1Response } from '@/api/intake';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { NEWS_NAME } from '../utils/news';
import { sidoViews } from '../utils/present-regions';
import { NewsNumber, newsNumberText } from './news-number';
import { SidoPicture } from './sido-picture';

const FACE_KINDS = ['notices', 'results'] as const;

export function NationalFace({
  regions,
  late
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 수집이 늦은 갈래다. */
  readonly late: readonly IntakeLane[];
}) {
  return (
    <>
      <dl data-slot='national-counts'>
        {FACE_KINDS.map((kind) => (
          <div key={kind}>
            <dt className='text-label font-semibold text-tile-sub'>{NEWS_NAME[kind]}</dt>
            <dd>
              <TileNumber size='fact'>
                <span className='sr-only'>
                  {newsNumberText({ kind, count: regions.totals[kind], late })}
                </span>
                <span aria-hidden>
                  <NewsNumber kind={kind} count={regions.totals[kind]} late={late} />
                </span>
              </TileNumber>
            </dd>
          </div>
        ))}
      </dl>
      <TileFigure>
        <SidoPicture sidos={sidoViews(regions, 'all')} />
      </TileFigure>
    </>
  );
}
