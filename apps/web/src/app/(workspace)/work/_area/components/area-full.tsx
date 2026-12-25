/** @module 책임: 펼친 `참가 제한 지역` — 왼쪽 시도 지도, 오른쪽 그 시도의 시군구와 최근 넣은 지역 — 을 잇는다. 누른 지역은 바로 목록의 조건이 되고 주소에만 남는다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Toggle } from '@/shared/ui/toggle';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { SheetFoot } from '@/app/(workspace)/work/_components/show-notices';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import { toggleArea, type Area } from '@/app/(workspace)/work/_utils/areas';
import { areaChange } from '@/app/(workspace)/work/_utils/notice-change';
import {
  areaButtons,
  countNote,
  firstSido,
  recentButtons,
  sidoViews,
  type AreaButton
} from '../utils/present-area-full';
import { AreaMap } from './area-map';
import './area.css';

export default function AreaFull() {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => <AreaPicker summary={summary} refreshing={refreshing} />}
    </ReadFull>
  );
}

function AreaPicker({
  summary,
  refreshing
}: {
  readonly summary: NoticeSummary;
  readonly refreshing: boolean;
}) {
  const { change } = useNoticeSearch();
  const [look, setLook] = useState(() => firstSido(summary));
  const { areas, basis, filter } = summary;
  const sidos = sidoViews(summary);
  const recent = recentButtons(summary);
  const toggle = (area: Area) => {
    const next = toggleArea(
      { chosen: filter.search.area, without: filter.search.without },
      areas,
      area,
      basis
    );
    change(areaChange(next, basis));
  };
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        <TileSide description='시도를 고른 뒤 시군구를 고르세요'>
          <AreaMap sidos={sidos} look={look} onLook={setLook} />
        </TileSide>
      </Refreshing>
      <TileSheet
        title={sidos.find(({ code }) => code === look)?.name ?? '시도'}
        description={countNote(summary, look) ?? undefined}
      >
        <Refreshing active={refreshing}>
          <AreaButtons
            label='시군구 고르기'
            buttons={look === null ? [] : areaButtons(summary, look)}
            onToggle={toggle}
          />
          {recent.length === 0 ? null : (
            <section data-slot='area-recent'>
              <h4>최근 넣은 지역</h4>
              <p>최근 1년 동안 많이 넣은 지역 순이에요</p>
              <AreaButtons label='최근 넣은 지역 고르기' buttons={recent} onToggle={toggle} />
            </section>
          )}
        </Refreshing>
        <SheetFoot>
          {areas.kind === 'nationwide' ? null : (
            <Button
              variant='ghost'
              interaction='quiet'
              className='h-11 text-control'
              onClick={() => change({ area: [], without: [], areaUnknown: false })}
            >
              전국 보기
            </Button>
          )}
        </SheetFoot>
      </TileSheet>
    </TileFull>
  );
}

function AreaButtons({
  label,
  buttons,
  onToggle
}: {
  readonly label: string;
  readonly buttons: readonly AreaButton[];
  readonly onToggle: (area: Area) => void;
}) {
  if (buttons.length === 0)
    return <p data-slot='area-none'>{customerStateCopy('block.empty.work').title}</p>;
  return (
    <div data-slot='area-buttons' role='group' aria-label={label}>
      {buttons.map(({ area, name, count, on }) => (
        <Toggle
          key={area.id}
          aria-label={`${name} ${formatCount(count)}`}
          pressed={on}
          onPressedChange={() => onToggle(area)}
          className='h-11.5 cursor-pointer justify-between gap-2 rounded-control bg-press px-3.5 text-control font-bold text-ink-1 tabular-nums hover:bg-line hover:text-ink-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90'
        >
          <span>{name}</span>
          <b>{groupDigits(count)}</b>
        </Toggle>
      ))}
    </div>
  );
}
