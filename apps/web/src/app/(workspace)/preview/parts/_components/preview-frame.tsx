/**
 * @module 책임: 부품 미리보기 한 장의 틀 — 제목, 부품 목록으로 돌아가는 링크, 주소 값으로 바뀌는 상태 고르기 줄(사업장 수·상태·긴 이름) — 을
 * 그린다. 상태가 주소에 남아 같은 주소를 보내면 같은 상태가 열린다(#1177).
 */
'use client';

import Link from 'next/link';
import { useQueryState } from 'nuqs';
import type { ReactNode } from 'react';

import { ChoiceChips } from '@/shared/ui/choice-chips';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { PREVIEW_BUSINESS_COUNTS } from '../_utils/preview-samples';
import type { PreviewPart, PreviewSwitchKey } from '../_utils/preview-parts';
import { PREVIEW_CHOICE_SWITCHES, previewSearchParsers } from '../_utils/preview-search';

function CountSwitch() {
  const [count, setCount] = useQueryState('nf', previewSearchParsers.nf);
  const [, setPicked] = useQueryState('biz');
  return (
    <div className='flex items-center gap-3'>
      <span id='preview-count' className='text-label font-semibold text-ink-2'>
        사업장 수
      </span>
      <ChoiceChips
        labelledBy='preview-count'
        choices={PREVIEW_BUSINESS_COUNTS.map((value) => ({ value, label: `${value}곳` }))}
        value={count}
        onValueChange={(next) => {
          void setPicked(null);
          void setCount(next);
        }}
      />
    </div>
  );
}

/** 주소 값 하나를 고르는 줄이다. 값은 주소에 남아 같은 주소를 보내면 같은 상태가 열린다. */
function SwitchRow<Value extends string>({
  id,
  label,
  choices,
  value,
  onValueChange
}: {
  readonly id: string;
  readonly label: string;
  readonly choices: readonly { readonly value: Value; readonly label: string }[];
  readonly value: Value;
  readonly onValueChange: (next: Value) => void;
}) {
  return (
    <div className='flex items-center gap-3'>
      <span id={id} className='text-label font-semibold text-ink-2'>
        {label}
      </span>
      <ChoiceChips labelledBy={id} choices={choices} value={value} onValueChange={onValueChange} />
    </div>
  );
}

function StateSwitch() {
  const [value, setValue] = useQueryState('state', previewSearchParsers.state);
  return (
    <SwitchRow
      id='preview-state'
      {...PREVIEW_CHOICE_SWITCHES.state}
      value={value}
      onValueChange={(next) => void setValue(next)}
    />
  );
}

function LongSwitch() {
  const [value, setValue] = useQueryState('long', previewSearchParsers.long);
  return (
    <SwitchRow
      id='preview-long'
      {...PREVIEW_CHOICE_SWITCHES.long}
      value={value}
      onValueChange={(next) => void setValue(next)}
    />
  );
}

function FigureSwitch() {
  const [value, setValue] = useQueryState('fig', previewSearchParsers.fig);
  return (
    <SwitchRow
      id='preview-fig'
      {...PREVIEW_CHOICE_SWITCHES.fig}
      value={value}
      onValueChange={(next) => void setValue(next)}
    />
  );
}

function TileSwitch() {
  const [value, setValue] = useQueryState('tile', previewSearchParsers.tile);
  return (
    <SwitchRow
      id='preview-tile'
      {...PREVIEW_CHOICE_SWITCHES.tile}
      value={value}
      onValueChange={(next) => void setValue(next)}
    />
  );
}

const SWITCH: Readonly<Record<PreviewSwitchKey, () => ReactNode>> = {
  nf: CountSwitch,
  state: StateSwitch,
  long: LongSwitch,
  fig: FigureSwitch,
  tile: TileSwitch
};

export function PreviewFrame({
  part,
  children
}: {
  readonly part: PreviewPart;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame labelledBy='parts-preview-title' width='panels' slot='parts-preview'>
      <PageHeader
        id='parts-preview-title'
        title={`부품 미리보기 · ${part.title}`}
        aside={
          <Link
            href='/preview/parts'
            className='inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-focus text-brand-strong outline-hidden hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-brand'
          >
            <Icons.chevronLeft aria-hidden className='size-4' />
            부품 목록
          </Link>
        }
      />
      <div className='flex flex-wrap items-center gap-x-8 gap-y-3'>
        {part.switches.map((name) => {
          const Switch = SWITCH[name];
          return <Switch key={name} />;
        })}
      </div>
      {children}
    </PageFrame>
  );
}
