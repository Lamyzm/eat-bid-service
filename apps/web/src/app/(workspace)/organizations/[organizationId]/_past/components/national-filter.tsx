/**
 * @module 책임: 크게 보기 판 띠의 `전국 낙찰` 거름 — 회색 조건 단추와 그 판(참가제한지역 고르기 한 칸, 품목 아홉 칸을 두 칸 격자로 둔 여럿 고르기와
 * 칸마다 건수, 아래 줄의 그린 점 수·실패 문장), 좁은 띠의 `⋯` 판에 넣을 같은 몸통 — 을 그린다. 거름은 전국 옅은 점에만 걸리고 판 안에서만
 * 살므로 묶음 이름을 단추 글과 판 머리에 둔다.
 */
'use client';

import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';
import { customerStateCopy } from '@eatbid/state-words';
import { useId } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ConditionRow } from '@/shared/ui/condition-row';
import { Icons } from '@/shared/ui/icons';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/shared/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Skeleton } from '@/shared/ui/skeleton';

import type { NationalItemToken } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type { NationalHazeData } from '../hooks/use-national-haze';
import {
  ALL_REGIONS_LABEL,
  filterChipText,
  itemRows,
  parseRegion,
  type RegionChoice,
  regionGroups,
  regionLabel,
  regionToken,
  sampleSentence
} from '../utils/national-filter';
import { MAX_TREND_LINES, TREND_LIMIT_NOTE } from '../utils/national-trend';

export interface NationalFilterModel {
  /** 받은 점이다. 처음 읽는 중이거나 못 읽었으면 null이다. */
  readonly data: NationalHazeData | null;
  readonly failed: boolean;
  readonly areas: NationalAreasV1Response | null;
  readonly items: readonly NationalItemToken[];
  readonly region: RegionChoice;
  readonly setItems: (next: readonly NationalItemToken[]) => void;
  readonly setRegion: (next: RegionChoice) => void;
}

/** 판 아래 줄이다. 실패는 상태 사전의 문장, 받았으면 그린 점 수, 처음 읽는 중이면 빈 줄이다. */
function footerText(model: NationalFilterModel): string {
  if (model.failed) return customerStateCopy('cell.read-failed', { subject: '전국 낙찰' }).title;
  if (model.data === null) return '';
  return sampleSentence(model.data.sampleCount, model.data.shown);
}

/** 처음 읽는 동안 품목 칸 아홉 자리에 두는 뼈대 수다. */
const ITEM_SLOTS = 9;

export function NationalFilterBody({
  model,
  folded = false
}: {
  readonly model: NationalFilterModel;
  /** 좁은 띠의 `⋯` 판 안이면 참이다. 그 판은 학교 조건 몸통 뒤에 이어 붙으므로 아래 줄을 판 끝에 한 번만 두고 붙들지 않는다. */
  readonly folded?: boolean;
}) {
  const selectId = useId();
  const headingId = useId();
  const itemsId = useId();
  const groups = model.areas === null ? [] : regionGroups(model.areas);
  const rows = model.data === null ? [] : itemRows(model.data.facets.items, model.items);
  const footer = footerText(model);
  return (
    // 품목 아홉 칸이 1366에서 스크롤 없이 다 보이게 넓은 창에서는 두 칸 격자다. 좁은 창(375)은 한 칸이고 판 안에서 내린다.
    <section aria-labelledby={headingId} data-slot='national-filter' className='grid gap-1 sm:w-md'>
      <h3 id={headingId} className='px-2 pt-1 text-table font-semibold text-ink-1'>
        전국 낙찰 조건
      </h3>
      <div className='grid gap-1 px-2 pb-1'>
        <label htmlFor={selectId} className='text-table font-medium text-ink-3'>
          참가제한지역
        </label>
        <NativeSelect
          id={selectId}
          className='w-full'
          value={regionToken(model.region) ?? ''}
          onChange={(event) => model.setRegion(parseRegion(event.target.value || null))}
        >
          <NativeSelectOption value=''>{ALL_REGIONS_LABEL}</NativeSelectOption>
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
      {model.data === null && !model.failed ? (
        // 처음 읽는 동안은 품목 칸 자리에 뼈대를 둔다 — 받은 뒤 칸이 들어와도 판 높이가 바뀌지 않게.
        <div className='grid grid-cols-1 gap-x-2 pt-8 sm:grid-cols-2'>
          {Array.from({ length: ITEM_SLOTS }, (_unused, index) => (
            <div key={index} className='flex min-h-row items-center px-2'>
              <Skeleton className='h-4 w-full' />
            </div>
          ))}
        </div>
      ) : null}
      {rows.length === 0 ? null : (
        <fieldset className='min-w-0'>
          <legend
            id={itemsId}
            className='flex h-row-caption items-end px-2 pb-1 text-table font-medium text-ink-3'
          >
            품목
          </legend>
          {/* 칸 숫자는 다른 거름(기간·지역) 아래 그 칸에 걸리는 공고 수다. 칸 안 여럿은 "또는"이라 다른 칸을 골라 둔 뒤 누르면 나오는 수와
              다르다 — 그래서 학교 판의 `고르면 나오는 공고 수`가 아니라 `그 칸만 골랐을 때`라고 말한다(소리 내 읽기 3회차). */}
          <div className='grid grid-cols-1 gap-x-2 sm:grid-cols-2'>
            {rows.map((row) => (
              <ConditionRow
                key={row.value}
                row={row}
                kind='checkbox'
                onCheckedChange={(checked) =>
                  model.setItems(
                    checked
                      ? [...model.items, row.value]
                      : model.items.filter((item) => item !== row.value)
                  )
                }
              />
            ))}
          </div>
          {model.items.length > MAX_TREND_LINES ? (
            <p className='px-2 pt-1 text-table text-ink-3'>{TREND_LIMIT_NOTE}</p>
          ) : null}
        </fieldset>
      )}
      {/* 아래 줄은 학교 조건 판과 같은 자리다. 숫자 뜻은 칸 숫자가 있을 때만 둘째 줄로 붙인다 — 그린 점 수 문장 뒤에 이으면 한 문장으로 읽힌다. */}
      <div
        className={cn(
          'mt-1 grid min-h-row content-center border-t border-line bg-panel px-2 py-1 text-table',
          !folded && 'sticky bottom-0'
        )}
      >
        <p role='status' className='font-semibold text-ink-2'>
          {footer}
        </p>
        {rows.length === 0 ? null : (
          <p className='text-ink-3'>숫자는 그 칸만 골랐을 때의 낙찰 건수</p>
        )}
      </div>
    </section>
  );
}

export function NationalFilterChip({ model }: { readonly model: NationalFilterModel }) {
  const label = filterChipText(model.region, regionLabel(model.region, model.areas), model.items);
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
      <PopoverContent
        variant='kit'
        align='start'
        aria-label='전국 낙찰 조건'
        className='max-w-(--available-width) pb-0'
      >
        <NationalFilterBody model={model} />
      </PopoverContent>
    </Popover>
  );
}
