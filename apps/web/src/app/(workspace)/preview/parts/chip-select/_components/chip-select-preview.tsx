/**
 * @module 책임: 칩 펼침 미리보기 한 장 — 공고 상세 분석 칩(품목·업체 수 하나 고르기)과 여러 개 고르기(업체, 10곳 이상이면 찾기 칸)를 사업장
 * 수·긴 이름에 맞춰 그린다. 고른 값은 이 화면 안에서만 바뀐다(#1177).
 */
'use client';

import { useState } from 'react';

import { Card } from '@/shared/ui/card';
import { ChipSelect, type ChipOption } from '@/shared/ui/chip-select';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';

const ITEMS: readonly ChipOption[] = [
  { value: 'meat', label: '육류', group: '신선' },
  { value: 'fish', label: '수산물', group: '신선' },
  { value: 'farm', label: '농산물', group: '신선' },
  { value: 'processed', label: '가공식품', group: '가공' },
  { value: 'rice', label: '쌀·잡곡', group: '가공' }
];

const FIRM_COUNTS: readonly ChipOption[] = [
  { value: 'all', label: '전체' },
  { value: 'le10', label: '10곳 이하' },
  { value: '11-20', label: '11~20곳' },
  { value: 'ge21', label: '21곳 이상' }
];

function labelOf(options: readonly ChipOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? '';
}

export function ChipSelectPreview() {
  const { businesses } = usePreviewSearch();
  const [item, setItem] = useState('meat');
  const [firmCount, setFirmCount] = useState('all');
  const [firms, setFirms] = useState<readonly string[]>([]);
  const firmOptions: readonly ChipOption[] = businesses.map((business) => ({
    value: business.businessId,
    label: business.name,
    note: business.placed === true ? '이 공고에 넣음' : undefined
  }));
  const pickedFirms = firms.filter((id) => firmOptions.some((option) => option.value === id));
  const firstFirm = labelOf(firmOptions, pickedFirms[0] ?? '');
  const firmText =
    pickedFirms.length === 0
      ? '전체 업체'
      : pickedFirms.length === 1
        ? firstFirm
        : `${firstFirm} 외 ${pickedFirms.length - 1}곳`;
  return (
    <PreviewFrame part={PREVIEW_PARTS[6]}>
      <div className='grid items-start gap-4 lg:grid-cols-2'>
        <Card variant='kit' className='grid gap-3 p-5'>
          <p className='text-table font-semibold text-ink-3'>
            하나 고르기 — 줄을 누르면 바로 바뀌고 닫혀요. 기본값에서 바뀐 칩은 파랑이에요.
          </p>
          <div className='flex flex-wrap items-center gap-2'>
            <ChipSelect
              label='품목'
              noun='품목'
              triggerText={`품목 ${labelOf(ITEMS, item)}`}
              options={ITEMS}
              value={item}
              changed={item !== 'meat'}
              onChange={setItem}
            />
            <ChipSelect
              label='업체 수'
              noun='항목'
              triggerText={
                firmCount === 'all' ? '업체 수' : `업체 ${labelOf(FIRM_COUNTS, firmCount)}`
              }
              options={FIRM_COUNTS}
              value={firmCount}
              changed={firmCount !== 'all'}
              onChange={setFirmCount}
            />
          </div>
        </Card>
        <Card variant='kit' className='grid gap-3 p-5'>
          <p className='text-table font-semibold text-ink-3'>
            여러 개 고르기 — 지금 계정 {businesses.length}곳, 10곳 이상이면 찾기 칸이 서요.
          </p>
          <div className='flex flex-wrap items-center justify-end gap-2'>
            <ChipSelect
              multiple
              align='end'
              label='업체'
              noun='업체'
              triggerText={firmText}
              options={firmOptions}
              value={
                pickedFirms.length === 0 ? firmOptions.map((option) => option.value) : pickedFirms
              }
              changed={pickedFirms.length > 0}
              resetValue={firmOptions.map((option) => option.value)}
              searchPlaceholder={firmOptions.length >= 10 ? '업체 찾기' : undefined}
              countText={(pending) => `${pending.length}곳 선택`}
              onChange={(next) => setFirms(next.length === firmOptions.length ? [] : next)}
            />
          </div>
        </Card>
      </div>
    </PreviewFrame>
  );
}
