/** @module 책임: 명단이 나오기 전이거나 유찰된 공고의 접힌 첫 칸 — 시간, 고른 사업장의 값이나 재공고, 사업장마다의 값이나 단계 — 을 세 자리에 놓고, 비킨 칸에 남길 줄을 정한다. */
import type { ReactNode } from 'react';

import { TileNumber } from '@/shared/ui/expand-board/tile-face';

import {
  NoticeStrip,
  StripAside,
  StripLead
} from '@/app/(workspace)/auctions/[auctionId]/_components/notice-strip';
import { durationText, type Progress } from '../utils/progress';
import type { OfferFace } from '../utils/strip-values';
import { CopyOffer } from './copy-offer';
import { isLongTime, ProgressTime } from './progress-time';

export function ProgressFace({
  progress,
  lines,
  name,
  offer,
  value,
  side
}: {
  readonly progress: Progress;
  readonly lines: readonly string[];
  readonly name: string | null;
  readonly offer: OfferFace | null;
  /** 둘째 자리다. 설 것이 없으면 자리를 두지 않는다. */
  readonly value: ReactNode;
  /** 셋째 자리다. */
  readonly side: ReactNode;
}) {
  const { title, main } = progress;
  const time = durationText(main);
  return (
    <>
      {offer === null ? (
        <TileNumber asideOnly>{time}</TileNumber>
      ) : (
        <>
          <TileNumber asideOnly>{offer.main.text}</TileNumber>
          <StripAside>
            <OfferAside name={name ?? ''} offer={offer} />
            <p>
              {title} {time}
            </p>
          </StripAside>
        </>
      )}
      <NoticeStrip>
        <StripLead title={title} isLong={isLongTime(main)} lines={lines}>
          <ProgressTime main={main} />
        </StripLead>
        {value}
        {side}
      </NoticeStrip>
    </>
  );
}

function OfferAside({ name, offer }: { readonly name: string; readonly offer: OfferFace }) {
  const { amount, copy, below } = offer;
  return (
    <>
      {amount === null ? null : (
        <div data-slot='notice-aside-money'>
          {amount}
          {copy === null ? null : (
            <CopyOffer name={name} digits={copy.digits} isOther={below?.kind === 'offer'} />
          )}
        </div>
      )}
      {below?.kind === 'offer' ? <p data-slot='notice-aside-offer'>추천 {below.percent}</p> : null}
    </>
  );
}
