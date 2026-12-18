/**
 * @module 책임: 전국 탭의 판 넷(지도·시도 표·고른 시도의 시군구 표·넓은 창 전국 순위)을 고른 시도 하나로 잇는다. 고름은 주소(`?sido=`)에 둔다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';

import { useSelectedSido } from '../hooks/use-selected-sido';
import type { NationalView } from '../utils/present-national';
import { AreaRank } from './area-rank';
import { AreaTable } from './area-table';
import { NationalMapPanel } from './national-map-panel';
import { SidoTable } from './sido-table';

const PANEL = 'rounded-panel bg-panel px-2 pt-4 pb-2 shadow-panel';
const HEAD = 'flex items-baseline justify-between gap-2 px-3 pb-2';
const TITLE = 'text-label font-bold text-ink-1';
const COUNT = 'text-table font-medium text-ink-3';

export function NationalBoard({
  view,
  preferredSidoId
}: {
  readonly view: NationalView;
  readonly preferredSidoId: string | null;
}) {
  const [selected, select] = useSelectedSido(
    view.sidos.map((sido) => sido.id),
    preferredSidoId
  );
  const sido = view.sidos.find((row) => row.id === selected);
  return (
    <>
      <NationalMapPanel view={view} selected={selected} onSelect={select} />
      <SidoTable sidos={view.sidos} selected={selected} onSelect={select} />
      <section
        aria-labelledby='national-sgg-title'
        aria-live='polite'
        className={`national-sgg ${PANEL}`}
      >
        <div className={HEAD}>
          <h2 id='national-sgg-title' className={TITLE}>
            {sido === undefined ? '시군구' : `${sido.name} 시군구`}
          </h2>
          <span className={COUNT}>{formatCount(sido?.areaCount ?? 0, '곳')}</span>
        </div>
        {sido === undefined || (sido.areas.length === 0 && sido.whole === null) ? (
          <p className='px-3 pb-2 text-table text-ink-3'>이 기간에 공고가 없어요</p>
        ) : (
          <AreaTable
            caption={`${sido.name} 참가제한지역별 낙찰 공고. 낙찰 공고 많은 순, 50건 아래는 뒤.`}
            rows={sido.areas}
            whole={sido.whole}
          />
        )}
        <p className='px-3 pt-2 text-table text-ink-3'>
          낙찰 값 가운데는 하한선보다 몇 %p 높은지 보여 줘요. 지역을 누르면 지역 상세로 가요.
        </p>
      </section>
      {/* 넓은 창에서만 서는 판이다(national-screen.css). 시도를 넘어 공고가 많은 지역을 한눈에 견준다. */}
      <section aria-labelledby='national-rank-title' className={`national-rank ${PANEL}`}>
        <div className={HEAD}>
          <h2 id='national-rank-title' className={TITLE}>
            낙찰 공고 많은 지역
          </h2>
          <span className={COUNT}>전국 낙찰 공고 많은 순</span>
        </div>
        <AreaRank rows={view.ranking} />
      </section>
    </>
  );
}
