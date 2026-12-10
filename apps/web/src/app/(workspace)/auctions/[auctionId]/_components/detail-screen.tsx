/**
 * @module 책임: 공고 상세 한 화면을 위에서 아래로 조립한다 — 사실 판, 사업장 값과 값이 놓인 자리, 비슷한 공고(학교·같은 지역·같은 품목 층의 공고 수·참여·기초금액), 개찰 뒤 명단(대기·못 읽음 포함).
 */
import { formatCount } from '@/shared/lib/number-format';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { CellsPanel } from '../_cells/components/cells-panel';
import { FactsPanel } from '../_facts/components/facts-panel';
import { PlaceChart } from '../_place/components/place-chart';
import { RosterTable } from '../_roster/components/roster-table';
import { ValuesPanel } from '../_values/components/values-panel';
import type { AuctionDetailView, RosterSection } from '../load-auction-detail';
import { DetailFrame } from './detail-frame';

function Roster({ section }: { readonly section: RosterSection }) {
  return (
    <section
      aria-labelledby='roster-title'
      data-slot='roster-panel'
      className='grid gap-3 rounded-panel bg-card px-7 py-5'
    >
      <div className='flex flex-wrap items-baseline gap-x-3'>
        <h2 id='roster-title' className='text-body font-bold'>
          명단
        </h2>
        {section.kind === 'table' ? (
          <p className='text-label font-semibold text-ink-2 tabular-nums'>
            참여 {formatCount(section.view.count, '곳')}
          </p>
        ) : null}
      </div>
      {section.kind === 'table' ? <RosterTable view={section.view} /> : null}
      {section.kind === 'waiting' ? (
        <p className='text-body text-ink-2'>eaT가 명단을 내면 여기에 보여요.</p>
      ) : null}
      {section.kind === 'failed' ? <ReadFailure subject='명단' /> : null}
    </section>
  );
}

export function DetailScreen({ view }: { readonly view: AuctionDetailView }) {
  return (
    <DetailFrame
      title={view.head.organization}
      phaseText={view.head.phaseText}
      subtitle={view.head.title}
    >
      <FactsPanel view={view.facts} />
      {view.values === null ? (
        <EmptyState title='이어진 사업장이 없어요.' />
      ) : (
        <>
          <ValuesPanel phase={view.phase} rows={view.values} score={view.score} />
          {view.place === null ? null : <PlaceChart view={view.place} />}
        </>
      )}
      {view.cells === null ? null : <CellsPanel view={view.cells} />}
      {view.roster === null ? null : <Roster section={view.roster} />}
    </DetailFrame>
  );
}
