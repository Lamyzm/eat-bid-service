/**
 * @module 책임: 공고 상세 상태(개찰 전·명단 대기·명단·유찰)를 골라 머리·판·오른쪽 칸을 틀에 놓는다. 같은 날 이 학교 공고 칸은 어느 상태에서나
 * 오른쪽 칸 아래에 둔다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';

import { PostScreen } from '../_post/components/post-screen';
import { PreScreen } from '../_pre/components/pre-screen';
import type { AuctionScreenView } from '../load-auction';
import { AuctionFrame, RESULTS_BACK, WORK_BACK } from './auction-frame';
import { AuctionHeading } from './auction-heading';
import { SameDayNotices } from './same-day-notices';

export function AuctionScreen({
  view,
  scope
}: {
  readonly view: AuctionScreenView;
  readonly scope: PrivateWorkspaceScope | null;
}) {
  const sameDay = <SameDayNotices lines={view.sameDay} />;
  return (
    <AuctionFrame
      back={view.kind === 'before-open' ? WORK_BACK : RESULTS_BACK}
      heading={<AuctionHeading view={view.heading} />}
    >
      {view.kind === 'before-open' ? (
        <PreScreen past={view.past} winners={view.winners} rail={view.rail} sameDay={sameDay} />
      ) : (
        <PostScreen
          body={view.body}
          past={view.past}
          sameDay={sameDay}
          scope={scope}
          auctionId={view.auctionId}
        />
      )}
    </AuctionFrame>
  );
}
