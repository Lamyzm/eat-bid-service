/**
 * @module 책임: 크게 보기 판 띠의 `전국 낙찰` 거름 — 회색 조건 단추와 그 판(지역 고르기 한 칸, 품목 칸마다 건수가 붙은 여럿 고르기, 아래 줄의
 * 건수 글), 좁은 띠의 `⋯` 판에 넣을 같은 몸통 — 을 그린다. 거름은 전국 옅은 점에만 걸리므로 묶음 이름을 단추 글과 판 머리에 둔다.
 */
'use client';

import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';
import { useId } from 'react';

import { Button } from '@/shared/ui/button';
import { ConditionPanelBody } from '@/shared/ui/condition-panel';
import { Icons } from '@/shared/ui/icons';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/shared/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { NationalItemToken } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type { NationalHazeData } from '../hooks/use-national-haze';
import {
  filterChipText,
  itemRows,
  parseRegion,
  type RegionChoice,
  regionGroups,
  regionLabel,
  regionToken,
  sampleText
} from '../utils/national-filter';

export interface NationalFilterModel {
  readonly data: NationalHazeData;
  readonly areas: NationalAreasV1Response | null;
  readonly items: readonly NationalItemToken[];
  readonly region: RegionChoice;
  readonly setItems: (next: readonly NationalItemToken[]) => void;
  readonly setRegion: (next: RegionChoice) => void;
}

export function NationalFilterBody({ model }: { readonly model: NationalFilterModel }) {
  const selectId = useId();
  const headingId = useId();
  const groups = model.areas === null ? [] : regionGroups(model.areas);
  const rows = itemRows(model.data.facets.items, model.items);
  return (
    <section aria-labelledby={headingId} data-slot='national-filter' className='grid gap-1'>
      <h3 id={headingId} className='px-2 pt-1 text-table font-semibold text-ink-1'>
        전국 낙찰
      </h3>
      <div className='grid gap-1 px-2 pb-1'>
        <label htmlFor={selectId} className='text-table font-medium text-ink-3'>
          지역
        </label>
        <NativeSelect
          id={selectId}
          className='w-full'
          value={regionToken(model.region) ?? ''}
          onChange={(event) => model.setRegion(parseRegion(event.target.value || null))}
        >
          <NativeSelectOption value=''>전국</NativeSelectOption>
          {groups.map((group) => (
            <NativeSelectOptGroup key={group.name} label={group.name}>
              {group.options.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
      </div>
      <ConditionPanelBody
        groups={[{ id: 'items', legend: '품목', kind: 'checkbox', rows }]}
        // 품목 칸 숫자는 다른 거름(기간·지역) 아래 그 칸에 걸리는 공고 수다 — 묶음 안 여럿은 "또는"인 묶음 꼴의 뜻과 같다.
        layout='columns'
        footer={`낙찰 ${sampleText(model.data.sampleCount, model.data.shown)}`}
        onChange={(change) => {
          const token = rows.find((row) => row.value === change.value)?.value;
          if (token === undefined) return;
          model.setItems(
            change.checked ? [...model.items, token] : model.items.filter((item) => item !== token)
          );
        }}
      />
    </section>
  );
}

export function NationalFilterChip({ model }: { readonly model: NationalFilterModel }) {
  const label = filterChipText(regionLabel(model.region, model.areas), model.items);
  return (
    <Popover>
      {/* 그림 띠의 조건 단추라 걸린 거름이어도 회색이다 — 차트 판에 파랑은 하한 위 내 점뿐이다(§9.6). */}
      <PopoverTrigger
        appearance='bare'
        title={label}
        render={<Button variant='chip' className='max-w-full pr-1' />}
      >
        <span className='truncate'>{label}</span>
        <Icons.chevronDown aria-hidden='true' className='size-4 text-ink-3' />
      </PopoverTrigger>
      <PopoverContent variant='kit' align='start' aria-label='전국 낙찰 조건' className='w-80 pb-0'>
        <NationalFilterBody model={model} />
      </PopoverContent>
    </Popover>
  );
}
