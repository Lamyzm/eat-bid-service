/** @module 책임: 접힌 전국 현황판 — 새 공고와 결과의 전국 건수, 시도마다 소식 수를 적은 큰 지도, 읽지 못한 소식의 마지막 수집 시각 — 을 그린다. */
import type { ReactNode } from 'react';

import type { IntakeRegionsV1Response } from '@/api/intake';
import { formatCount } from '@/shared/lib/number-format';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { NumberSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { FlowText } from '@/shared/ui/flow-number';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-at';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import type { LastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { NEWS_NAME, newsCount, newsCountText, newsDigits } from '../utils/news';
import { sidoViews } from '../utils/present-regions';
import { SidoPicture } from './sido-picture';

const FACE_KINDS = ['notices', 'results'] as const;

export function NationalFace({
  regions,
  unreadLanes,
  unreadSince
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
  /** 읽지 못한 갈래를 언제까지 수집했는지다. */
  readonly unreadSince: readonly LastCollected[];
}) {
  const unplaced = newsCount(regions.unknownRegion, 'all');
  return (
    <>
      <div data-slot='national-counts'>
        <Totals>
          {(kind) => (
            <TileNumber size='fact'>
              <span className='sr-only'>
                {newsCountText(regions.totals[kind], kind, unreadLanes)}
              </span>
              <span aria-hidden>
                <EntryNumber followed={false}>
                  {newsDigits(regions.totals[kind], kind, unreadLanes)}
                </EntryNumber>
              </span>
            </TileNumber>
          )}
        </Totals>
        {/* 지도에 적힌 수의 합이 위의 두 수와 다른 까닭이다. */}
        {unplaced === 0 ? null : (
          <TileCaption>
            <FlowText>{`지역 미표시 ${formatCount(unplaced)}`}</FlowText>
          </TileCaption>
        )}
      </div>
      <TileFigure>
        <SidoPicture sidos={sidoViews(regions, { kind: 'all', unreadLanes })} counted='all' />
        {unreadSince.length === 0 ? null : (
          <p data-slot='national-unread'>
            {unreadSince.map((time) => (
              <span key={time.noun}>
                <CollectedAt {...time} />
              </span>
            ))}
          </p>
        )}
      </TileFigure>
    </>
  );
}

/**
 * 읽는 동안의 뼈대다. 옆으로 밀려나도 남는 두 건수의 자리를 그대로 차지한다. 폭은 세 자리 건수의 폭(글자 셋에서 자간 셋을 뺀 것)이라, 좁은 칸에서도 실제
 * 건수처럼 한 줄에 서거나 줄을 바꾼다.
 */
export function NationalFaceSkeleton() {
  return (
    <div aria-hidden data-slot='national-counts'>
      <Totals>{() => <NumberSkeleton size='fact' className='w-[calc(3ch-0.135em)]' />}</Totals>
    </div>
  );
}

function Totals({
  children
}: {
  readonly children: (kind: (typeof FACE_KINDS)[number]) => ReactNode;
}) {
  return (
    <dl>
      {FACE_KINDS.map((kind) => (
        <div key={kind}>
          <dt className='text-label font-semibold text-tile-sub'>{NEWS_NAME[kind]}</dt>
          <dd>{children(kind)}</dd>
        </div>
      ))}
    </dl>
  );
}
