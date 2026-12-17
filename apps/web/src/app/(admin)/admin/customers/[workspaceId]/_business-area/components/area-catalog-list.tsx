/**
 * @module 책임: 넣을 지역 창의 목록 자리를 그린다 — 지역 목록을 읽는 중·못 읽음·찾은 결과(없으면 없다는 말)를 고르고, 시도 묶음마다
 * `… 전체` 머리 줄과 시군구 체크박스를 둔다(#482). 고른 값과 저장은 창(`area-dialog`)이 갖는다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import type { EligibilityArea } from '@/api/eligibility-areas';
import { Checkbox } from '@/shared/ui/checkbox';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Label } from '@/shared/ui/label';
import { Skeleton } from '@/shared/ui/skeleton';

import type { AreaCatalogState } from '../hooks/use-area-catalog';
import { areaName, filterGroups } from '../utils/present-area';

const NO_MATCH = customerStateCopy('block.empty.area-search').title;

export function AreaCatalogList({
  catalog,
  query,
  chosen,
  onToggle
}: {
  readonly catalog: AreaCatalogState;
  readonly query: string;
  readonly chosen: readonly EligibilityArea[];
  readonly onToggle: (area: EligibilityArea, checked: boolean) => void;
}) {
  switch (catalog.kind) {
    case 'reading':
      return (
        <div className='grid gap-2 p-3'>
          <Skeleton className='h-6 w-40' />
          <Skeleton className='h-6 w-full' />
          <Skeleton className='h-6 w-full' />
        </div>
      );
    case 'failed':
      return (
        <div className='p-3'>
          <ReadFailure subject='지역 목록' onRetry={catalog.retry} />
        </div>
      );
    case 'ready':
      return (
        <AreaGroups
          groups={filterGroups(catalog.groups, query)}
          picked={new Set(chosen.map((area) => area.codeValueId))}
          onToggle={onToggle}
        />
      );
  }
}

/** 줄 전체가 label이라 글자를 눌러도 켜진다(공통 Checkbox가 정한 꼴). */
function AreaOption({
  area,
  checked,
  onToggle,
  head = false
}: {
  readonly area: EligibilityArea;
  readonly checked: boolean;
  readonly onToggle: (area: EligibilityArea, checked: boolean) => void;
  readonly head?: boolean;
}) {
  return (
    <li>
      <Label
        className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control px-2 py-2 text-body hover:bg-press ${head ? 'font-semibold' : 'font-normal'}`}
      >
        {/* Base UI 체크박스는 form 안에서 Enter를 받으면 저장 단추를 대신 누른다. 여러 곳을 고르는 중에 고른 일부만 저장되고
            창이 닫히지 않게 Enter를 막는다 — 저장은 단추로만 한다(#884). */}
        <Checkbox
          checked={checked}
          onCheckedChange={(next) => onToggle(area, next)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
        {areaName(area)}
      </Label>
    </li>
  );
}

/**
 * 시도 묶음마다 `… 전체` 줄을 머리로 따로 두고 시군구를 그 아래에 둔다. `전체`는 그 시도 전체 제한 공고 한 코드이지 시도의 모든 공고가
 * 아니다 — 시군구와 같은 줄에 섞어 두면 "이것 하나면 다 된다"로 읽힌다.
 */
function AreaGroups({
  groups,
  picked,
  onToggle
}: {
  readonly groups: ReturnType<typeof filterGroups>;
  readonly picked: ReadonlySet<string>;
  readonly onToggle: (area: EligibilityArea, checked: boolean) => void;
}) {
  if (groups.length === 0) return <p className='px-3 py-4 text-body text-ink-3'>{NO_MATCH}</p>;
  return groups.map((group) => (
    <div
      key={group.all.codeValueId}
      role='group'
      aria-label={areaName(group.all)}
      className='border-b border-line px-1.5 py-1.5 last:border-b-0'
    >
      <ul className='grid gap-0.5'>
        <AreaOption
          area={group.all}
          checked={picked.has(group.all.codeValueId)}
          onToggle={onToggle}
          head
        />
      </ul>
      {group.parts.length === 0 ? null : (
        <ul className='grid gap-0.5 ps-7 sm:grid-cols-2'>
          {group.parts.map((area) => (
            <AreaOption
              key={area.codeValueId}
              area={area}
              checked={picked.has(area.codeValueId)}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </div>
  ));
}
