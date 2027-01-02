/**
 * @module 책임: 고른 업체를 목록, 점 그래프, 전체 표 가운데 하나로 그리고, 없으면 까닭을 적는다. 목록과 표는 열다섯 줄씩 늘리고, 점 그래프는 고른 업체 한
 * 줄을 아래에 보인다(#1676).
 */
'use client';

import { useState } from 'react';

import type { OperatorFirmListRule } from '@/api/operator';
import { ROWS, type FirmListChange } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import { useRevealMore } from '../hooks/use-reveal-more';
import { awardBarEnd } from '../utils/award-bars';
import { widerSearch } from '../utils/conditions';
import type { BidAxis } from '../utils/dot-plot';
import type { FindView } from '../utils/find-view';
import type { FirmRow } from '../utils/firm-rows';
import { FirmDots } from './firm-dots';
import { FirmList } from './firm-list';
import { FirmTable } from './firm-table';

interface FirmResultsProps {
  readonly view: FindView;
  readonly axis: BidAxis;
  readonly rule: OperatorFirmListRule | null;
  readonly periodName: string;
  /** 보일 줄 수다. 점 그래프에는 쓰지 않는다. */
  readonly rows: number;
  /** 연락 조건으로 거른 목록이다. */
  readonly showContact: boolean;
  readonly noteOf: (row: FirmRow) => readonly string[];
  readonly onSearch: (change: FirmListChange) => void;
  /** 빈 목록을 넓힌다. 누른 단추가 사라지므로 부르는 쪽이 초점을 옮긴다. */
  readonly onWiden: (change: FirmListChange) => void;
}

export function FirmResults(props: FirmResultsProps) {
  const { view } = props;
  // 점 그래프는 묶음에 드는 업체가 없어도 그 밖의 업체를 그린다.
  if (view.shape === 'dots' && view.scope.length > 0) return <DotResults {...props} />;
  return view.listed.length === 0 ? <NoFirms {...props} /> : <FirmLines {...props} />;
}

function NoFirms({ view, onWiden }: FirmResultsProps) {
  if (view.searching) {
    return (
      <EmptyState
        title='그 이름의 업체가 없어요'
        description='지난 12달 동안 투찰한 업체만 찾을 수 있어요'
      />
    );
  }
  const wider = widerSearch(view);
  return (
    <EmptyState
      title='조건에 맞는 업체가 없어요'
      action={
        wider === null ? undefined : (
          <Button onClick={() => onWiden(wider.change)}>{wider.label}</Button>
        )
      }
    />
  );
}

function FirmLines({
  view,
  periodName,
  rows: count,
  showContact,
  noteOf,
  onSearch
}: FirmResultsProps) {
  const { listed } = view;
  // 줄마다 링크는 업체 이름 하나다.
  const { list, reveal } = useRevealMore<HTMLDivElement>('a');
  const rows = listed.slice(0, count);
  return (
    <>
      <div ref={list}>
        {view.shape === 'table' ? (
          <FirmTable
            rows={rows}
            sort={view.sort}
            onSort={(sort) => onSearch({ sort })}
            periodName={periodName}
            showPlace={view.mixed}
            showContact={showContact}
            showRecommendable={view.recommendableCounted}
          />
        ) : (
          <FirmList
            rows={rows}
            barEnd={awardBarEnd(listed)}
            periodName={periodName}
            noteOf={noteOf}
          />
        )}
      </div>
      {listed.length <= rows.length ? null : (
        <Button
          variant='ghost'
          className='w-full text-brand-strong'
          onClick={() => reveal(rows.length, () => onSearch({ rows: rows.length + ROWS }))}
        >
          {formatCount(Math.min(ROWS, listed.length - rows.length), '곳')} 더 보기
        </Button>
      )}
    </>
  );
}

function DotResults({ view, axis, rule, periodName, noteOf }: FirmResultsProps) {
  const { scope, listed } = view;
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  // 처음에는 목록의 첫 업체를 보인다.
  const pinned =
    scope.find(({ firm }) => firm.supplierPartyId === pinnedId) ?? listed[0] ?? scope[0];
  return (
    <>
      <FirmDots
        view={view}
        axis={axis}
        rule={rule}
        periodName={periodName}
        pinnedId={pinned?.firm.supplierPartyId ?? null}
        onPin={setPinnedId}
      />
      {pinned === undefined ? null : (
        <FirmList
          rows={[pinned]}
          barEnd={awardBarEnd([pinned])}
          periodName={periodName}
          noteOf={noteOf}
        />
      )}
    </>
  );
}
