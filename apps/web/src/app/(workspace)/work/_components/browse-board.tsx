/**
 * @module 책임: 운영자가 업체 하나를 둘러볼 때의 넣을 공고 판(오늘 마감·마감 묶음 목록)을 그린다. 그 업체 하나를 사업장 하나로 놓고, 조건 판과
 * 즉시 반영은 두지 않는다 — 둘러보기는 고객 계정의 조건·바뀐 줄 읽기와 무관한 운영자 확인 화면이다.
 */
'use client';

import type { BidBoardRowWire } from '@eatbid/contracts/api/v1/me';

import { DueBars } from '../_today/components/due-bars';
import { TodayDue } from '../_today/components/today-due';
import { presentTodayDue } from '../_today/utils/present-today-due';
import { BROWSE_BUSINESS_ID, withBrowseCells } from '../_list/utils/present-browse-cells';
import { presentWorkGroups } from '../_list/utils/present-work-groups';
import { WorkList } from '../_list/components/work-list';

export function BrowseBoard({
  rows,
  asOf,
  firmName
}: {
  readonly rows: readonly BidBoardRowWire[];
  readonly asOf: string;
  readonly firmName: string;
}) {
  const groups = presentWorkGroups({
    rows: withBrowseCells(rows).map((wire) => ({ wire, arrivedAt: null })),
    now: asOf,
    businesses: [{ id: BROWSE_BUSINESS_ID, name: firmName, receiving: true }],
    selectedBusinesses: []
  });
  const today = presentTodayDue(groups);
  return (
    <section
      aria-labelledby='work-title'
      className='rounded-panel bg-panel px-3 pt-2 pb-2 shadow-panel max-sm:px-1'
    >
      <TodayDue view={today} bars={<DueBars bars={today.bars} />} />
      <WorkList
        groups={groups}
        asOf={null}
        flash={null}
        focus={null}
        onReadingChange={() => undefined}
      />
    </section>
  );
}
