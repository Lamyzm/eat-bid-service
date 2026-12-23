/**
 * @module 책임: 펼친 전국 현황판을 잇는다. 왼쪽에서 볼 소식과 지역을 고르고, 오른쪽에 그 지역의 개찰 진행과 새 공고·결과가 섞인 목록 하나를 둔다. 고른 것은 펼쳐
 * 있는 동안만 산다.
 */
'use client';

import { useState } from 'react';

import type { IntakeRegionsV1Response } from '@/api/intake';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { useFeed } from '../hooks/use-feed';
import { regionsBuilt } from '../hooks/use-regions';
import { useSameBuild } from '../hooks/use-same-build';
import { newsCount, type NewsKind } from '../utils/news';
import {
  openingLook,
  openingProgress,
  pickedName,
  sidoViews,
  sigunguBoard
} from '../utils/present-regions';
import { filterOf, openingPick, pickNation, pickSido, pickSigungus } from '../utils/region-pick';
import { CollectedNote } from './collected-note';
import { FeedList } from './feed-list';
import { UnplacedCount } from './map-head';
import { NewsPicker } from './news-picker';
import { OpeningLine } from './opening-line';
import { SidoPicker } from './sido-picker';
import { SidoSelect } from './sido-select';
import { SigunguPicker } from './sigungu-picker';

export default function NationalFull({
  regions,
  late,
  homeSido
}: {
  readonly regions: IntakeRegionsV1Response;
  /** 수집이 늦은 갈래다. */
  readonly late: readonly IntakeLane[];
  /** 내가 넣은 공고가 가장 많은 시도다. 처음 타일에 보인다. */
  readonly homeSido: string | null;
}) {
  const [kind, setKind] = useState<NewsKind>('all');
  const [pick, setPick] = useState(() => openingPick(openingLook(regions, homeSido)));
  const feed = useFeed({ kind: kind === 'all' ? null : kind, ...filterOf(pick) });
  const listed = feed.read.kind === 'ready' && !feed.read.refreshing ? feed.read.value.built : null;
  useSameBuild(regionsBuilt(regions), listed);
  const news = { kind, late };
  const sidos = sidoViews(regions, news);
  const unplaced = newsCount(regions.unknownRegion, kind);
  const name = pickedName(regions, pick);
  return (
    <TileFull>
      <TileSide>
        <NewsPicker totals={regions.totals} late={late} picked={kind} onPick={setKind} />
        <div data-slot='national-maps'>
          <SidoPicker
            sidos={sidos}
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
            onSido={() => setPick(pickSido(pick.look))}
            onSigungus={(sigungus) => setPick(pickSigungus(pick, sigungus))}
          />
        </div>
        <div data-slot='national-foot'>
          <CollectedNote />
          {/* 지도를 접은 좁은 자리에서만 보인다. 지도가 있으면 지도 머리가 같은 말을 한다. */}
          <UnplacedCount count={unplaced} noun='지역' />
        </div>
      </TileSide>
      <TileSheet
        title={
          <span title={name} className='block truncate'>
            {name}
          </span>
        }
        description={<OpeningLine progress={openingProgress(regions, pick, late)} />}
      >
        <FeedList {...feed} />
      </TileSheet>
    </TileFull>
  );
}
