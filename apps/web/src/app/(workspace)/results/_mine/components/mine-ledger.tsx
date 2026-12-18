/**
 * @module 책임: 결과 `내 공고`의 브라우저 쪽 입구 — 주소 조건을 읽어 그 조건의 장부를 읽고, 읽는 중·권한 없음·실패·장부를 판 자리에서
 * 가른다. 장부가 오면 판(`MineBoard`)에 넘긴다.
 */
'use client';

import { ForbiddenNotice } from '@/capabilities/account';
import type { PrivateWorkspaceScope } from '@/api/account';
import { ReadFailure } from '@/shared/ui/empty-state';

import { useResultsConditions } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import type { ResultsBusiness } from '@/app/(workspace)/results/_utils/present-results-businesses';
import { useLedgerBoard } from '../hooks/use-ledger-board';
import { MineBoard } from './mine-board';
import { WithHead } from './with-head';
import { MineScreenSkeleton } from './mine-skeleton';

export function MineLedger({
  scope,
  businesses
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly businesses: readonly ResultsBusiness[];
}) {
  const control = useResultsConditions();
  const board = useLedgerBoard(scope, control.conditions);
  switch (board.kind) {
    case 'pending':
      return <MineScreenSkeleton />;
    case 'forbidden':
      return (
        <WithHead>
          <ForbiddenNotice />
        </WithHead>
      );
    case 'failed':
      return (
        <WithHead>
          <ReadFailure subject='결과' onRetry={board.retry} />
        </WithHead>
      );
    case 'ledger':
      return (
        <MineBoard
          scope={scope}
          control={control}
          response={board.response}
          rows={board.rows}
          businesses={businesses}
          more={board.more}
        />
      );
  }
}
