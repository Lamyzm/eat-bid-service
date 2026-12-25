/**
 * @module 책임: 펼친 전국 현황판을 잇는다. 왼쪽에서 볼 소식과 지역을 고르고, 오른쪽에 그 지역의 개찰 진행과 새 공고·결과가 섞인 목록 하나를 둔다. 고른 것은 펼쳐
 * 있는 동안만 산다.
 */
'use client';

import { useState } from 'react';

import type { IntakeRegionsV1Response } from '@/api/intake';
import { buildOpeningsRoute } from '@/routing/openings';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetLink } from '@/app/(workspace)/home/_components/sheet-link';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { useFeed } from '../hooks/use-feed';
import { regionsBuilt } from '../hooks/use-regions';
import { useRereadMarksWhenApart } from '../hooks/use-reread-marks';
import { newsCount, type NewsKind } from '../utils/news';
import {
  dayPictureOf,
  openingLook,
  openingProgress,
  pickedName,
  sidoViews,
  sigunguBoard
} from '../utils/present-regions';
import { filterOf, openingPick, pickNation, pickSido, pickSigungus } from '../utils/region-pick';
import { CollectedNote } from './collected-note';
import { FeedList } from './feed-list';
import { NewsPicker } from './news-picker';
import { OpeningLine } from './opening-line';
import { SidoPicker } from './sido-picker';
import { SidoSelect } from './sido-select';
import { SigunguPicker } from './sigungu-picker';

export default function NationalFull({
  regions,
  unreadLanes,
  homeSido
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
  /** 내가 넣은 공고가 가장 많은 시도다. 처음 타일에 보인다. */
  readonly homeSido: string | null;
}) {
  const [kind, setKind] = useState<NewsKind>('all');
  const [pick, setPick] = useState(() => openingPick(openingLook(regions, homeSido)));
  const feed = useFeed({ kind: kind === 'all' ? null : kind, ...filterOf(pick) });
  useRereadMarksWhenApart(regionsBuilt(regions), feed.built);
  const news = { kind, unreadLanes };
  const sidos = sidoViews(regions, news);
  const unplaced = newsCount(regions.unknownRegion, kind);
  const name = pickedName(regions, pick);
  return (
    <TileFull>
      <TileSide>
        <NewsPicker
          totals={regions.totals}
          unreadLanes={unreadLanes}
          picked={kind}
          onPick={setKind}
        />
        <div data-slot='national-maps'>
          <SidoPicker
            sidos={sidos}
            counted={kind}
            pick={pick}
            unknown={unplaced}
            onNation={() => setPick(pickNation(pick))}
            onSido={(sido) => setPick(pickSido(sido))}
          />
          <SidoSelect
            options={sidos}
            value={
              pick.scope === 'nation' ? null : (sidos.find(({ id }) => id === pick.look) ?? null)
            }
            onChange={(sido) => setPick(sido === null ? pickNation(pick) : pickSido(sido.id))}
            className='bg-panel max-lg:data-[size=sm]:h-11'
          />
          <SigunguPicker
            board={sigunguBoard(regions, pick.look, news)}
            pick={pick}
            unplacedSido={unplaced}
            onSido={() => setPick(pickSido(pick.look))}
            onSigungus={(sigungus) => setPick(pickSigungus(pick, sigungus))}
          />
        </div>
        <div data-slot='national-foot'>
          <CollectedNote />
        </div>
      </TileSide>
      <TileSheet
        title={
          <span title={name} className='block truncate'>
            {name}
          </span>
        }
        link={
          <SheetLink href={buildOpeningsRoute(dayPictureOf(regions, pick))}>
            그림으로 보기
          </SheetLink>
        }
        description={<OpeningLine progress={openingProgress(regions, pick, unreadLanes)} />}
      >
        <FeedList {...feed} />
      </TileSheet>
    </TileFull>
  );
}
