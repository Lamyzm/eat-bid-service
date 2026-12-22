/**
 * @module 책임: 툴팁 미리보기 한 장 — 어두운 말풍선 한 줄과, 숫자 카드의 사업장별 숫자 팁(사업장 1·3·12곳, 열세 곳 두 단)을 사업장 수·긴 이름에
 * 맞춰 그린다. 팁은 마우스를 올리거나 키보드 초점을 두면 열린다(#1177).
 */
'use client';

import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { StatCards, type StatItem } from '@/shared/ui/stat-cards';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import {
  previewBreakdown,
  previewBusinesses
} from '@/app/(workspace)/preview/parts/_utils/preview-samples';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';

const VALUES = [30, 14, 10];

function item(key: string, breakdown: StatItem['breakdown']): StatItem {
  return {
    key,
    label: '오늘 내 개찰',
    value: { kind: 'number', value: 54, format: { kind: 'count', unit: '건' } },
    sub: '개찰 완료 14 · 대기 중 40',
    figure: 'calendar',
    meaning: 'mine',
    breakdown
  };
}

export function TooltipPreview() {
  const { businesses, long } = usePreviewSearch();
  const rows = previewBreakdown(
    businesses,
    businesses.map((_, index) => VALUES[index] ?? 0)
  );
  // 사업장 수 고르기와 상관없이 열두 곳에 한 곳을 더해 두 단으로 나뉘는 꼴을 늘 본다.
  const twelve = previewBusinesses('12', long);
  const thirteen = [
    ...previewBreakdown(
      twelve,
      twelve.map((_, index) => VALUES[index] ?? 0)
    ),
    { key: '113', name: long ? '열세째 농산물 유통 주식회사' : '열세째상회', value: '0건' }
  ];
  return (
    <PreviewFrame part={PREVIEW_PARTS[5]}>
      <div className='grid items-start gap-4 lg:grid-cols-3'>
        <Card variant='kit' className='grid gap-3 p-5'>
          <p className='text-table font-semibold text-ink-3'>한 줄 말풍선</p>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant='neutral' size='md' className='w-fit cursor-pointer' />}
            >
              11월 막대
            </TooltipTrigger>
            <TooltipContent>11월 · 넣은 194 · 낙찰 3</TooltipContent>
          </Tooltip>
        </Card>
        <Card variant='kit' className='grid gap-3 p-5'>
          <p className='text-table font-semibold text-ink-3'>
            사업장별 숫자 — 지금 계정 {businesses.length}곳(1곳이면 팁 없음)
          </p>
          <StatCards layout='joined' items={[item('now', rows)]} />
        </Card>
        <Card variant='kit' className='grid gap-3 p-5'>
          <p className='text-table font-semibold text-ink-3'>사업장별 숫자 — 13곳(두 단)</p>
          <StatCards layout='joined' items={[item('thirteen', thirteen)]} />
        </Card>
      </div>
    </PreviewFrame>
  );
}
