/**
 * @module 책임: 결과 `내 지역 최근 30일 낙찰`의 화면 상태(목록·사업장 없음·권한 없음·조회 실패)를 하나씩 골라 놓는다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { ReadFailure } from '@/shared/ui/empty-state';

import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { presentResultsBusinesses } from '@/app/(workspace)/results/_utils/present-results-businesses';
import type { AreaAwardsPageView } from '@/app/(workspace)/results/others/load-area-awards';
import { OthersAwards } from './others-awards';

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
        <ResultsBoard label='내 지역 최근 30일 낙찰'>
          <ForbiddenNotice />
        </ResultsBoard>
      );
    case 'failed':
      return (
        <ResultsBoard label='내 지역 최근 30일 낙찰'>
          <ReadFailure subject='내 지역 최근 30일 낙찰' />
        </ResultsBoard>
      );
    case 'no-business':
      return (
        <ResultsBoard label='내 지역 최근 30일 낙찰'>
          <NoBusinessNotice />
        </ResultsBoard>
      );
    case 'ready':
      if (scope === null)
        return (
          <ResultsBoard label='내 지역 최근 30일 낙찰'>
            <ReadFailure subject='내 지역 최근 30일 낙찰' />
          </ResultsBoard>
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
