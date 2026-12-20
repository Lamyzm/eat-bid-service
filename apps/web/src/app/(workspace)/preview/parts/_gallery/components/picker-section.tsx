/**
 * @module 책임: 부품 미리보기의 사업장 고르기 두 쓰임 — 홈·결과(고른 값을 주소 `biz`에 남김)와 공고 상세(이 공고에 넣은 곳이 앞, 고른 차례 점) —
 * 을 상태에 맞춰 그린다.
 */
'use client';

import { useState } from 'react';

import {
  MultiBusinessPicker,
  MultiBusinessPickerSkeleton
} from '@/entities/business-picker/components/multi-business-picker';
import type { PickerBusiness } from '@/entities/business-picker/utils/present-business-picker';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { PanelHeading } from '@/shared/ui/panel-heading';

import type { PreviewState } from '../utils/preview-search';

// 고른 차례 색 점은 그림의 사업장 색을 따른다 — 실제 색은 분석판(#1183)이 정한다. 여기서는 차례가 보이도록 토큰 색 넷을 쓴다.
const ORDER_DOT = ['bg-brand-strong', 'bg-brand', 'bg-caution', 'bg-ink-3'] as const;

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

export function PickerSection({
  state,
  businesses,
  value,
  onChange
}: {
  readonly state: PreviewState;
  readonly businesses: readonly PickerBusiness[];
  readonly value: readonly string[];
  readonly onChange: (next: readonly string[]) => void;
}) {
  const placed = businesses
    .filter((business) => business.placed === true)
    .map((business) => business.businessId);
  const [auctionValue, setAuctionValue] = useState<readonly string[]>(placed.slice(0, 1));
  const shown = state === 'failed' || state === 'empty' ? [] : businesses;
  return (
    <div className='grid gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]'>
      <section
        aria-labelledby='preview-account-picker'
        className='grid content-start gap-4 rounded-summary bg-panel p-7 shadow-panel'
      >
        <PanelHeading
          id='preview-account-picker'
          title='사업장 고르기 · 홈·결과'
          note={`주소 biz=${value.join(',') || '(없음, 전체 사업장)'}`}
          actions={
            state === 'loading' ? (
              <MultiBusinessPickerSkeleton mode='account' />
            ) : (
              <MultiBusinessPicker
                mode='account'
                businesses={shown}
                value={value}
                onChange={onChange}
              />
            )
          }
        />
      </section>
      <section
        aria-labelledby='preview-auction-picker'
        className='grid content-start gap-3 rounded-summary bg-panel p-4 shadow-panel'
      >
        <h2 id='preview-auction-picker' className='sr-only'>
          사업장 고르기 · 공고 상세
        </h2>
        {state === 'loading' ? (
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
          <Button
            variant='outline'
            size='sm'
            className='cursor-pointer rounded-cta border-line bg-panel text-control'
          >
            <Icons.externalLink aria-hidden />
            eaT에서 열기
          </Button>
          <Button
            variant='outline'
            size='sm'
            className='cursor-pointer rounded-cta border-line bg-panel text-control'
          >
            <Icons.download aria-hidden />
            보고서 내려받기
          </Button>
        </div>
      </section>
    </div>
  );
}
