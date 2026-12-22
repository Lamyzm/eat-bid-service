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
import type { PreviewPart } from '../_utils/preview-parts';
import {
  PREVIEW_STATE_LABEL,
  PREVIEW_STATES,
  previewSearchParsers
} from '../_utils/preview-search';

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

function StateSwitch() {
  const [state, setState] = useQueryState('state', previewSearchParsers.state);
  return (
    <div className='flex items-center gap-3'>
      <span id='preview-state' className='text-label font-semibold text-ink-2'>
        상태
      </span>
      <ChoiceChips
        labelledBy='preview-state'
        choices={PREVIEW_STATES.map((value) => ({ value, label: PREVIEW_STATE_LABEL[value] }))}
        value={state}
        onValueChange={(next) => void setState(next)}
      />
    </div>
  );
}

function LongSwitch() {
  const [long, setLong] = useQueryState('long', previewSearchParsers.long);
  return (
    <div className='flex items-center gap-3'>
      <span id='preview-long' className='text-label font-semibold text-ink-2'>
        이름
      </span>
      <ChoiceChips
        labelledBy='preview-long'
        choices={[
          { value: '0', label: '보통' },
          { value: '1', label: '긴 이름' }
        ]}
        value={long}
        onValueChange={(next) => void setLong(next)}
      />
    </div>
  );
}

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
            className='inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-focus text-brand-strong outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
          >
            <Icons.chevronLeft aria-hidden className='size-4' />
            부품 목록
          </Link>
        }
      />
      <div className='flex flex-wrap items-center gap-x-8 gap-y-3'>
        {part.switches.includes('state') ? <StateSwitch /> : null}
        {part.switches.includes('nf') ? <CountSwitch /> : null}
        {part.switches.includes('long') ? <LongSwitch /> : null}
      </div>
      {children}
    </PageFrame>
  );
}
