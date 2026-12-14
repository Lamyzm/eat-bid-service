/** @module 책임: 공고 상세 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { AuctionFrame, AuctionTitle, WORK_BACK } from './_components/auction-frame';

export default function AuctionError({ retry }: { readonly retry: () => void }) {
  return (
    <AuctionFrame back={WORK_BACK} heading={<AuctionTitle>공고</AuctionTitle>}>
      <RouteFailure subject='공고' retry={retry} />
    </AuctionFrame>
  );
}
