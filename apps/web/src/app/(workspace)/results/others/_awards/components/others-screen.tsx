/**
 * @module 책임: 결과 `내 지역 다른 공고`의 화면 상태(목록·사업장 없음·권한 없음·조회 실패)를 하나씩 골라 놓는다.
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
  scope,
  passActive
}: {
  readonly view: AreaAwardsPageView;
  readonly scope: PrivateWorkspaceScope | null;
  /** 계정 이용권이 지금 살아 있는가. 사업장 칩이 값 받는 곳을 센다. 못 읽었으면 null이다. */
  readonly passActive: boolean | null;
}) {
  switch (view.kind) {
    case 'forbidden':
      return (
        <ResultsBoard label='내 지역 다른 공고'>
          <ForbiddenNotice />
        </ResultsBoard>
      );
    case 'failed':
      return (
        <ResultsBoard label='내 지역 다른 공고'>
          <ReadFailure subject='내 지역 다른 공고' />
        </ResultsBoard>
      );
    case 'no-business':
      return (
        <ResultsBoard label='내 지역 다른 공고'>
          <NoBusinessNotice />
        </ResultsBoard>
      );
    case 'ready':
      if (scope === null)
        return (
          <ResultsBoard label='내 지역 다른 공고'>
            <ReadFailure subject='내 지역 다른 공고' />
          </ResultsBoard>
        );
      return (
        <OthersAwards
          scope={scope}
          businesses={presentResultsBusinesses(
            view.businesses,
            view.awards.businesses.map((business) => business.businessId),
            passActive
          )}
        />
      );
  }
}
