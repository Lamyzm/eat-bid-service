/**
 * @module 책임: 결과 `내 공고`의 화면 상태(장부·사업장 없음·권한 없음·조회 실패)를 하나씩 골라 놓는다. 상태마다 사용자가 할 일이 다르므로
 * 같은 빈 화면으로 합치지 않는다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { ReadFailure } from '@/shared/ui/empty-state';

import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { presentResultsBusinesses } from '@/app/(workspace)/results/_utils/present-results-businesses';
import type { MyResultsView } from '@/app/(workspace)/results/load-my-results';
import { MineLedger } from './mine-ledger';

export function MineScreen({
  view,
  scope,
  passActive
}: {
  readonly view: MyResultsView;
  /** 개인 캐시 key의 계정·워크스페이스다. 세션을 못 읽었으면 null이다. */
  readonly scope: PrivateWorkspaceScope | null;
  /** 계정 이용권이 지금 살아 있는가. 사업장 칩이 값 받는 곳을 센다. 못 읽었으면 null이다. */
  readonly passActive: boolean | null;
}) {
  switch (view.kind) {
    case 'forbidden':
      return (
        <ResultsBoard label='내 공고'>
          <ForbiddenNotice />
        </ResultsBoard>
      );
    case 'failed':
      return (
        <ResultsBoard label='내 공고'>
          <ReadFailure subject='결과' />
        </ResultsBoard>
      );
    case 'no-business':
      return (
        <ResultsBoard label='내 공고'>
          <NoBusinessNotice />
        </ResultsBoard>
      );
    case 'ready':
      if (scope === null)
        return (
          <ResultsBoard label='내 공고'>
            <ReadFailure subject='결과' />
          </ResultsBoard>
        );
      return (
        <MineLedger
          scope={scope}
          businesses={presentResultsBusinesses(
            view.reads.businesses,
            view.reads.ledger.businesses
              .filter((business) => business.linked)
              .map((business) => business.businessId),
            passActive
          )}
        />
      );
  }
}
