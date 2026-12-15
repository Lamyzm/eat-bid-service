/** @module 책임: 유효하지 않거나 없는 공고 id에서 화면과 같은 틀 안에 `page.not-found`와 돌아갈 단추를 보인다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

import { AuctionFrame, AuctionTitle, WORK_BACK } from './_components/auction-frame';

export default function AuctionNotFound() {
  return (
    <AuctionFrame back={WORK_BACK} heading={<AuctionTitle>공고</AuctionTitle>}>
      <NotFoundState headingLevel={2} />
    </AuctionFrame>
  );
}
