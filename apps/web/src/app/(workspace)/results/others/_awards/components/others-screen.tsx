/**
 * @module 책임: 결과 `내 지역 다른 공고`의 화면 상태(목록·사업장 없음·권한 없음·조회 실패)를 하나씩 골라 놓는다.
 */
import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { ReadFailure } from '@/shared/ui/empty-state';

import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';
import { presentResultsBusinesses } from '@/app/(workspace)/results/_utils/present-results-businesses';
import type { AreaAwardsPageView } from '@/app/(workspace)/results/others/load-area-awards';
import { OthersAwards } from './others-awards';

/** 목록을 못 읽은 상태도 머리 판(제목·보기 탭) 아래에 선다. */
function WithHead({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ResultsHead tab='others' meta={null} />
      {children}
    </>
  );
}

export function OthersScreen({
  view,
  scope
}: {
  readonly view: AreaAwardsPageView;
  readonly scope: PrivateWorkspaceScope | null;
}) {
  switch (view.kind) {
    case 'forbidden':
      return (
        <WithHead>
          <ForbiddenNotice />
        </WithHead>
      );
    case 'failed':
      return (
        <WithHead>
          <ReadFailure subject='내 지역 다른 공고' />
        </WithHead>
      );
    case 'no-business':
      return (
        <WithHead>
          <NoBusinessNotice />
        </WithHead>
      );
    case 'ready':
      if (scope === null)
        return (
          <WithHead>
            <ReadFailure subject='내 지역 다른 공고' />
          </WithHead>
        );
      return (
        <OthersAwards
          scope={scope}
          businesses={presentResultsBusinesses(
            view.businesses,
            view.awards.businesses.map((business) => business.businessId)
          )}
        />
      );
  }
}
