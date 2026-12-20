/**
 * @module 책임: 재설계 공용 부품 미리보기 화면을 조립한다 — 사업장 수·상태 고르기 줄과 부품 판들(숫자 카드 둘, 판 머리·날짜 머리·빈 상태·툴팁,
 * 사업장 고르기 둘)을 주소의 `nf`·`state`·`biz`에 맞춰 그린다(#1177).
 */
'use client';

import { useQueryState } from 'nuqs';

import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { PREVIEW_BUSINESS_COUNTS, previewBusinesses } from '../utils/preview-samples';
import { PREVIEW_STATES, previewSearchParsers, type PreviewState } from '../utils/preview-search';
import { ListSection } from './list-section';
import { PickerSection } from './picker-section';
import { StatSection } from './stat-section';

const STATE_LABEL: Record<PreviewState, string> = {
  ready: '다 읽음',
  loading: '읽는 중',
  empty: '빈 칸',
  failed: '읽기 실패'
};

export function PartsGallery() {
  const [count, setCount] = useQueryState('nf', previewSearchParsers.nf);
  const [state, setState] = useQueryState('state', previewSearchParsers.state);
  const [picked, setPicked] = useQueryState(
    BUSINESS_IDS_SEARCH_KEY,
    businessIdsParser.withDefault([]).withOptions({ history: 'replace' })
  );
  const businesses = previewBusinesses(count);
  const known = picked.filter((id) => businesses.some((business) => business.businessId === id));
  const pickedBusinesses =
    known.length === 0
      ? businesses
      : known.flatMap((id) => businesses.filter((business) => business.businessId === id));
  return (
    <PageFrame labelledBy='parts-preview-title' width='panels' slot='parts-preview'>
      <PageHeader
        id='parts-preview-title'
        title='공용 부품 미리보기'
        aside='시안 1797778559-692d'
      />
      <div className='flex flex-wrap items-center gap-x-8 gap-y-3'>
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
        <div className='flex items-center gap-3'>
          <span id='preview-state' className='text-label font-semibold text-ink-2'>
            상태
          </span>
          <ChoiceChips
            labelledBy='preview-state'
            choices={PREVIEW_STATES.map((value) => ({ value, label: STATE_LABEL[value] }))}
            value={state}
            onValueChange={(next) => void setState(next)}
          />
        </div>
      </div>
      <PickerSection
        state={state}
        businesses={businesses}
        value={known}
        onChange={(next) => void setPicked(next.length === 0 ? null : [...next])}
      />
      <StatSection state={state} businesses={businesses} picked={pickedBusinesses} />
      <ListSection state={state} />
    </PageFrame>
  );
}
