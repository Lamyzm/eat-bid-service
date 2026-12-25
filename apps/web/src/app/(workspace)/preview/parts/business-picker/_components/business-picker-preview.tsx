/**
 * @module 책임: 사업장 고르기 미리보기 한 장 — 홈·결과 쓰임(고른 값을 주소 `biz`에 남김)과 공고 상세 쓰임(이 공고에 넣은 곳 먼저, 고른 차례
 * 색 점, 기준 사업장)을 사업장 수·상태·긴 이름에 맞춰 나란히 그린다(#1177).
 */
'use client';

import { useState } from 'react';

import {
  MultiBusinessPicker,
  MultiBusinessPickerSkeleton
} from '@/entities/business-picker/components/multi-business-picker';
import { OpenInEat } from '@/capabilities/open-in-eat';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Icons } from '@/shared/ui/icons';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';

// 고른 차례 색 점은 그림의 사업장 색을 따른다 — 실제 색은 분석판(#1183)이 정한다. 여기서는 차례가 보이도록 토큰 색 넷을 쓴다.
const ORDER_DOT = ['bg-brand-strong', 'bg-brand', 'bg-caution', 'bg-ink-3'] as const;

const PREVIEW_NOTICE = {
  externalBidId: '900000000001',
  displayBidNo: 'E261225-000001-0',
  school: '가온중학교'
};

function OrderDot({ order }: { readonly order: number | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mx-0.5 size-2.5 shrink-0 rotate-45 rounded-[2px]',
        order === null ? 'bg-transparent' : ORDER_DOT[Math.min(order, ORDER_DOT.length - 1)]
      )}
    />
  );
}

function renderOrderDot(order: number | null) {
  return <OrderDot order={order} />;
}

export function BusinessPickerPreview() {
  const { state, businesses, known, pick } = usePreviewSearch();
  const placed = businesses
    .filter((business) => business.placed === true)
    .map((business) => business.businessId);
  const [auctionValue, setAuctionValue] = useState<readonly string[]>(placed.slice(0, 1));
  // 사업장을 읽지 못했거나 없으면 고르기를 그리지 않는다 — 화면이 사업장 없는 자리를 따로 말한다.
  const shown = state === 'failed' || state === 'empty' ? [] : businesses;
  const loading = state === 'loading';
  return (
    <PreviewFrame part={PREVIEW_PARTS[1]}>
      <div className='grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]'>
        <Card variant='kit' className='grid gap-4 p-7'>
          <div className='flex items-center justify-between gap-4'>
            <h2 className='text-section font-extrabold text-ink-1'>홈 · 결과</h2>
            {loading ? (
              <MultiBusinessPickerSkeleton mode='account' />
            ) : (
              <MultiBusinessPicker
                mode='account'
                businesses={shown}
                value={known}
                onChange={pick}
              />
            )}
          </div>
          <p className='text-label text-ink-3'>
            주소{' '}
            <code className='font-semibold text-ink-2'>
              biz={known.join(',') || '(없음 · 전체 사업장)'}
            </code>
          </p>
        </Card>
        <Card variant='kit' className='grid gap-3 p-4'>
          <h2 className='sr-only'>공고 상세</h2>
          {loading ? (
            <MultiBusinessPickerSkeleton mode='auction' />
          ) : (
            <MultiBusinessPicker
              mode='auction'
              businesses={shown}
              value={auctionValue}
              onChange={setAuctionValue}
              resetValue={placed.slice(0, 1)}
              marker={renderOrderDot}
            />
          )}
          <div className='grid grid-cols-2 gap-2'>
            <OpenInEat place='card' notice={PREVIEW_NOTICE} />
            <Button variant='outline' size='sm' className='cursor-pointer rounded-cta text-control'>
              <Icons.download aria-hidden />
              보고서 내려받기
            </Button>
          </div>
        </Card>
      </div>
    </PreviewFrame>
  );
}
