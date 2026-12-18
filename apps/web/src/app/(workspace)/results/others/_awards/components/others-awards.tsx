/**
 * @module 책임: 결과 `내 지역 다른 공고` 화면을 조립한다 — 주소의 사업장 고름·찾기 글로 지난 30일 낙찰을 쪽으로 읽고, 머리 판의 기준 줄과
 * 판 안의 주인공·도구 줄·목록(또는 지역 미정·옛 코드 지역·빈 목록·읽기 실패)·다음 쪽을 놓는다(시안 R3 `drawOthers`).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { buildAnalysisRoute } from '@/routing/analysis';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';

import { BusinessFilter } from '@/app/(workspace)/results/_components/business-filter';
import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';
import { SearchField } from '@/app/(workspace)/results/_components/search-field';
import { useResultsConditions } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import type { ResultsBusiness } from '@/app/(workspace)/results/_utils/present-results-businesses';
import { useAreaAwards } from '../hooks/use-area-awards';
import { presentAwardGroups, presentAwards } from '../utils/present-awards';
import { AwardsHero } from './awards-hero';
import { AwardsList } from './awards-list';
import { OthersScreenSkeleton } from './others-skeleton';

export function OthersAwards({
  scope,
  businesses
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly businesses: readonly ResultsBusiness[];
}) {
  const control = useResultsConditions();
  const { businessIds, q } = control.conditions;
  const read = useAreaAwards(scope, businessIds, q);
  if (read.kind === 'pending') return <OthersScreenSkeleton />;
  if (read.kind === 'forbidden')
    return (
      <>
        <ResultsHead tab='others' meta={null} />
        <ForbiddenNotice />
      </>
    );
  const picked = businesses.find((business) => business.id === businessIds[0]) ?? null;
  const label = `${picked === null ? '' : `${picked.name} · `}지난 30일 낙찰`;
  const tools = (search: boolean) => (
    <div className='flex flex-wrap items-center gap-2 px-5 pt-4 max-sm:px-4 max-sm:pt-3'>
      {businesses.length > 1 ? (
        <BusinessFilter
          businesses={businesses}
          selected={businessIds[0] ?? null}
          onChange={control.setBusiness}
        />
      ) : null}
      {search ? (
        <>
          <SearchField value={control.searchText} onChange={control.setSearch} />
          <span className='ml-2 text-label text-ink-3 max-sm:ml-0'>값 · 기초금액 대비 %</span>
          <span className='flex-1 max-sm:hidden' />
          <Link
            href={buildAnalysisRoute({
              areaId: null,
              period: '12m',
              businessId: picked?.id ?? null
            })}
            className='inline-flex min-h-6 items-center gap-0.5 text-label font-medium text-ink-1 hover:underline hover:decoration-line hover:underline-offset-4'
          >
            심화 분석에서 보기
            <Icons.chevronRight aria-hidden className='size-3.5 text-ink-3' />
          </Link>
        </>
      ) : null}
    </div>
  );

  if (read.kind === 'failed')
    // 판 안에서만 실패를 말한다. 머리 판(제목·탭)은 남아 내 공고로 돌아갈 길이 있다(시안 R3 `다른 공고 불러오기 실패`).
    return (
      <>
        <ResultsHead tab='others' meta={null} />
        <Card>
          <div className='flex flex-wrap items-center gap-4 px-5 py-6 max-sm:px-4'>
            <p className='text-body text-ink-2'>내 지역 다른 공고를 불러오지 못했어요</p>
            <Button
              variant='neutral'
              size='sm'
              className='font-medium text-ink-2'
              onClick={read.retry}
            >
              다시 시도
            </Button>
          </div>
        </Card>
      </>
    );

  const view = presentAwards(read.response);
  let body: ReactNode;
  if (view.kind === 'area-unset') {
    // 넣을 지역을 모르는 사업장은 운영자가 지역을 정할 때까지 공고를 추측해 펼치지 않는다(#502 결정 4).
    const copy = customerStateCopy('business.checking');
    body = (
      <>
        <AwardsHero label={label} total={null} areas={null} legacy={null} />
        {tools(false)}
        <EmptyState title={copy.title} description={copy.detail[0]} />
      </>
    );
  } else if (view.kind === 'legacy-area') {
    // 옛 코드 사업장: `0건`이라 말하지 않고 그 사실과 할 일 하나만.
    body = (
      <>
        <AwardsHero label={label} total={null} areas={null} legacy={null} />
        {tools(false)}
        <div className='flex flex-wrap items-center gap-4 px-5 pt-6 pb-5 max-sm:px-4'>
          <p className='text-body text-ink-2'>
            이 사업장 참가제한지역({view.areas})은 지금 eaT 공고에 쓰이지 않아요
          </p>
          <Link
            href='/account'
            className='inline-flex min-h-6 items-center gap-0.5 text-label font-medium text-ink-1 hover:underline hover:decoration-line hover:underline-offset-4'
          >
            사업장 지역 다시 고르기
            <Icons.chevronRight aria-hidden className='size-3.5 text-ink-3' />
          </Link>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <AwardsHero label={label} total={view.total} areas={view.areas} legacy={view.legacy} />
        {tools(true)}
        {read.rows.length === 0 ? (
          <div className='flex flex-wrap items-center gap-4 px-5 pt-6 pb-5 max-sm:px-4'>
            <p className='text-body text-ink-2'>조건에 맞는 공고가 없어요</p>
            {q === null && picked === null ? null : (
              <Button
                variant='neutral'
                size='sm'
                className='font-medium text-ink-2'
                onClick={control.clear}
              >
                조건 빼기
              </Button>
            )}
          </div>
        ) : (
          <>
            <AwardsList groups={presentAwardGroups(read.rows, read.response.period.throughDate)} />
            {read.more === null ? null : (
              <div className='px-5 pt-2 pb-5 max-sm:px-4'>
                <Button
                  variant='neutral'
                  size='sm'
                  className='font-medium text-ink-2'
                  disabled={read.more.loading}
                  onClick={read.more.load}
                >
                  30줄 더 보기
                  <span className='font-normal text-ink-3 tabular-nums'>
                    {read.rows.length}/{read.response.total}
                  </span>
                  <Icons.chevronDown aria-hidden className='text-ink-3' />
                </Button>
              </div>
            )}
          </>
        )}
      </>
    );
  }
  return (
    <>
      <ResultsHead tab='others' meta={view.meta} />
      <Card>{body}</Card>
    </>
  );
}

function Card({ children }: { readonly children: ReactNode }) {
  return (
    <section aria-labelledby='others-hero' className='rounded-summary bg-panel pb-3 shadow-panel'>
      {children}
    </section>
  );
}
