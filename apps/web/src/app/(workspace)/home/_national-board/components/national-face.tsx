/** @module 책임: 접힌 전국 현황판 — 새 공고와 결과의 전국 건수, 시도마다 소식 수를 적은 큰 지도, 읽지 못한 소식의 마지막 수집 시각 — 을 그린다. */
'use client';

import type { IntakeRegionsV1Response } from '@/api/intake';
import { formatCount } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-at';
import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { NEWS_NAME, newsCount, newsCountText } from '../utils/news';
import { sidoViews } from '../utils/present-regions';
import { NewsNumber } from './news-number';
import { SidoPicture } from './sido-picture';

const FACE_KINDS = ['notices', 'results'] as const;

export function NationalFace({
  regions,
  unreadLanes
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
}) {
  const unplaced = newsCount(regions.unknownRegion, 'all');
  return (
    <>
      <div data-slot='national-counts'>
        <dl>
          {FACE_KINDS.map((kind) => (
            <div key={kind}>
              <dt className='text-label font-semibold text-tile-sub'>{NEWS_NAME[kind]}</dt>
              <dd>
                <TileNumber size='fact'>
                  <span className='sr-only'>
                    {newsCountText(regions.totals[kind], kind, unreadLanes)}
                  </span>
                  <span aria-hidden>
                    <NewsNumber
                      kind={kind}
                      count={regions.totals[kind]}
                      unreadLanes={unreadLanes}
                    />
                  </span>
                </TileNumber>
              </dd>
            </div>
          ))}
        </dl>
        {/* 지도에 적힌 수의 합이 위의 두 수와 다른 까닭이다. */}
        {unplaced === 0 ? null : <TileCaption>지역 미표시 {formatCount(unplaced)}</TileCaption>}
      </div>
      <TileFigure>
        <SidoPicture sidos={sidoViews(regions, { kind: 'all', unreadLanes })} />
        <UnreadSince lanes={unreadLanes} />
      </TileFigure>
    </>
  );
}

/** 읽지 못한 갈래를 언제까지 수집했는지다. 펼친 판과 같이 지도 아래쪽에 선다. */
function UnreadSince({ lanes }: { readonly lanes: readonly IntakeLane[] }) {
  const last = lastCollected(useIntakeMarks(), lanes);
  if (last === null) return null;
  return (
    <p data-slot='national-unread'>
      <CollectedAt {...last} />
    </p>
  );
}
