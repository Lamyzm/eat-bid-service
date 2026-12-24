/** @module 책임: 유효하지 않거나 없는 공고 id에서 화면과 같은 머리 줄 아래에 `page.not-found`와 돌아갈 단추를 보인다. */
import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { NotFoundState } from '@/shared/ui/not-found-state';

import { AuctionHeaderRow } from './_components/auction-header-row';

export default function AuctionNotFound() {
  return (
    <BoardScreen header={<AuctionHeaderRow title='공고' />}>
      <NotFoundState headingLevel={2} />
    </BoardScreen>
  );
}
