/**
 * @module 책임: 개찰 전 오른쪽 따라오는 칸 — 사업장 고르기, 고른 사업장의 큰 값, 계산 시각, `eaT에서 열기`, 다른 사업장 접은 목록 — 을 그린다.
 * 값 칸을 못 읽었거나 사업장이 없으면 그 까닭 한 덩이만 둔다.
 */
'use client';

import { ForbiddenNotice } from '@/capabilities/account';
import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { BusinessPicker } from '@/entities/business-picker/components/business-picker';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';

import { usePickedBusiness } from '../hooks/use-picked-business';
import type { ValueRailView } from '../utils/value-rail-view';
import { BusinessTrailing } from './business-trailing';
import { OtherBusinesses } from './other-businesses';
import { ValueModels } from './value-models';

function Body({ view }: { readonly view: ValueRailView }) {
  switch (view.kind) {
    case 'unread':
      return <ReadFailure subject='값' />;
    case 'forbidden':
      return <ForbiddenNotice />;
    case 'no-business':
      return <NoBusinessNotice />;
    case 'closed':
      return <EmptyState title='마감됐어요. 개찰을 기다리고 있어요' />;
    case 'values':
      return <Values view={view} />;
  }
}

function Values({ view }: { readonly view: Extract<ValueRailView, { kind: 'values' }> }) {
  const ids = view.businesses.map((business) => business.businessId);
  const { picked, pick } = usePickedBusiness(ids);
  const chosen = view.businesses.find((business) => business.businessId === picked);
  // 줄 오른쪽 표시는 사업장마다 한 번 만들어 둔다. 고르기 칸이 줄을 그릴 때 꺼내 쓴다.
  const trailing = new Map(
    view.businesses.map((business) => [
      business.businessId,
      <BusinessTrailing key={business.businessId} business={business} />
    ])
  );
  return (
    // 긴 사업장 이름이 grid 최소 폭을 밀어 칸 밖으로 넘치지 않게 열을 칸 폭에 묶는다(고르기 칸은 말줄임).
    <div className='grid min-w-0 grid-cols-1 gap-4'>
      <BusinessPicker
        // 값 받는 곳·안 받는 곳으로 가르지 않는다 — 고른 사업장의 값 칸이 `지역 미정`처럼 까닭을 말한다(12-14 결정).
        options={{
          receiving: view.businesses.map(({ businessId, name }) => ({ businessId, name })),
          notReceiving: [],
          foldLabel: null
        }}
        value={picked ?? ''}
        onChange={pick}
        trailing={(businessId) => trailing.get(businessId) ?? null}
      />
      {chosen === undefined ? null : (
        <div className='grid gap-1'>
          <BidValueCell cell={chosen.cell} size='hero' />
          <p className='text-table text-ink-3'>
            {view.computedText === null ? '기초금액 대비' : `${view.computedText} · 기초금액 대비`}
          </p>
        </div>
      )}
      {/* 고른 사업장 값이 없으면(88% 공고·계산 전) 선정 상자를 두지 않는다 — 그 모델이 `–`를 낸 것처럼 읽힌다. */}
      {chosen?.models == null || chosen.cell.kind !== 'value' ? null : <ValueModels models={chosen.models} />}
      <a
        href={EAT_SITE_URL}
        target='_blank'
        rel='noopener noreferrer'
        aria-label='eaT에서 열기, 첫 화면이 새 창으로 열림'
        className={buttonVariants({ variant: 'default', size: 'cta', className: 'w-full' })}
      >
        eaT에서 열기
        <Icons.externalLink aria-hidden className='size-4' />
      </a>
      <OtherBusinesses
        businesses={view.businesses.filter((business) => business.businessId !== picked)}
      />
    </div>
  );
}

export function ValueRail({ view }: { readonly view: ValueRailView }) {
  return (
    <Card variant='kit' data-slot='value-rail' className='grid min-w-0 grid-cols-1 gap-4 p-panel'>
      <h2 className='text-label font-bold text-ink-1'>eatbid 값</h2>
      <Body view={view} />
    </Card>
  );
}
