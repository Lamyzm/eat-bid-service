/**
 * @module 책임: 결과 `내 공고`의 화면 상태(장부·사업장 없음·권한 없음·조회 실패)를 하나씩 골라 놓는다. 상태마다 사용자가 할 일이 다르므로
 * 같은 빈 화면으로 합치지 않는다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { ReadFailure } from '@/shared/ui/empty-state';

import { presentResultsBusinesses } from '@/app/(workspace)/results/_utils/present-results-businesses';
import type { MyResultsView } from '@/app/(workspace)/results/load-my-results';
import { MineLedger } from './mine-ledger';
import { WithHead } from './with-head';

export function MineScreen({
  view,
  scope
}: {
  readonly view: MyResultsView;
  /** 개인 캐시 key의 계정·워크스페이스다. 세션을 못 읽었으면 null이다. */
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
          <ReadFailure subject='결과' />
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
            <ReadFailure subject='결과' />
          </WithHead>
        );
      return (
        <MineLedger
          scope={scope}
          businesses={presentResultsBusinesses(
            view.reads.businesses,
            view.reads.ledger.businesses
              .filter((business) => business.linked)
              .map((business) => business.businessId)
          )}
        />
      );
  }
}
