/**
 * @module 책임: 결과 `내 지역 다른 공고` 판을 조립한다 — 주소의 사업장 고름을 읽어 그 사업장들의 지난 30일 낙찰을 쪽으로 읽고, 지역 미정·옛
 * 코드 지역·빈 목록·목록을 답 상자·조건 줄(기간 글·사업장 고르기)·목록·다음 쪽 자리에 놓는다(확정 시안 core9 result.html).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { BusinessFilter } from '@/app/(workspace)/results/_components/business-filter';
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
  const read = useAreaAwards(scope, control.conditions.businessIds);
  if (read.kind === 'pending') return <OthersScreenSkeleton />;
  if (read.kind === 'forbidden')
    return (
      <ResultsBoard label='내 지역 다른 공고'>
        <ForbiddenNotice />
      </ResultsBoard>
    );
  if (read.kind === 'failed')
    return (
      <ResultsBoard label='내 지역 다른 공고'>
        <ReadFailure subject='내 지역 다른 공고' onRetry={read.retry} />
      </ResultsBoard>
    );
  const view = presentAwards(read.response);
  return (
    <ResultsBoard label='내 지역 다른 공고'>
      {view.kind === 'ready' ? <AwardsHero total={view.total} areas={view.areas} /> : null}
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 px-2 pt-3 pb-1 max-sm:px-1'>
        {view.kind === 'ready' ? (
          <span className='text-label text-ink-2 tabular-nums'>{view.period}</span>
        ) : null}
        {businesses.length > 1 ? (
          <BusinessFilter
            businesses={businesses}
            selected={control.conditions.businessIds[0] ?? null}
            onChange={control.setBusiness}
          />
        ) : null}
      </div>
      <Body view={view} read={read} onClear={() => control.setBusiness(null)} />
    </ResultsBoard>
  );
}

function Body({
  view,
  read,
  onClear
}: {
  readonly view: ReturnType<typeof presentAwards>;
  readonly read: Extract<ReturnType<typeof useAreaAwards>, { kind: 'awards' }>;
  readonly onClear: () => void;
}) {
  if (view.kind === 'area-unset') {
    // 넣을 지역을 모르는 사업장은 운영자가 지역을 정할 때까지 공고를 추측해 펼치지 않는다(#502 결정 4).
    const copy = customerStateCopy('business.checking');
    return <EmptyState title={copy.title} description={copy.detail[0]} />;
  }
  if (view.kind === 'legacy-area')
    return (
      <EmptyState
        title={`이 사업장의 참가제한지역(${view.areas})은 요즘 eaT 공고에 나오지 않아요`}
        action={
          <Button variant='secondary' onClick={onClear}>
            전체 사업장 보기
          </Button>
        }
      />
    );
  if (read.rows.length === 0) return <EmptyState title='최근 30일 동안 내 지역에 낙찰된 다른 공고가 없어요' />;
  return (
    <>
      <AwardsList groups={presentAwardGroups(read.rows, read.response.period.throughDate)} />
      {read.more === null ? null : (
        <div className='flex justify-center pt-3 pb-1'>
          <Button variant='secondary' disabled={read.more.loading} onClick={read.more.load}>
            {/* 한 쪽은 30건이다. 남은 것이 그보다 적으면 남은 수만 말한다. 괄호 안은 지금 펼친 수/전체 수다. */}
            {`${formatCount(Math.min(30, read.response.total - read.rows.length))} 더 보기 (${formatCount(read.rows.length, '')}/${formatCount(read.response.total, '')})`}
          </Button>
        </div>
      )}
    </>
  );
}
