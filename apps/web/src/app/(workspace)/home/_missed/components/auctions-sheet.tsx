/**
 * @module 책임: 놓쳤지만 eatbid 추천이면 낙찰인 공고 판을 그린다. 위에는 고른 공고 하나의 값 자리가 그대로 있고, 아래 표에서 줄을 바꾸면 위가 따라 바뀐다.
 */
'use client';

import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';
import { useState } from 'react';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatCount, formatWon } from '@/shared/lib/number-format';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import { dateText } from '@/app/(workspace)/home/_utils/kst-text';
import { organizationNameOf } from '@/app/(workspace)/home/_utils/notices';
import type { MissedAuctions } from '../hooks/use-missed-auctions';
import { WOULD_WIN_TITLE } from '../utils/present-missed';
import { valueGauge, wholeWon, type NameOfTone } from '../utils/value-gauge';
import { AuctionsTable } from './auctions-table';
import { ValueGauge } from './value-gauge';

export function AuctionsSheet({ listed }: { readonly listed: MissedAuctions }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked =
    listed.auctions.find((auction) => auction.auctionId === pickedId) ?? listed.auctions[0];
  if (picked === undefined)
    return (
      <TileSheet title={WOULD_WIN_TITLE} description='조건에 맞는 공고가 없어요'>
        {null}
      </TileSheet>
    );
  return (
    <TileSheet
      resetKey={listed.month ?? 'year'}
      title={
        <NoticeName
          auctionId={picked.auctionId}
          organization={organizationNameOf(picked.organization.label)}
          className='text-section'
        />
      }
      description={<PickedAuction auction={picked} />}
    >
      <AuctionsTable
        auctions={listed.auctions}
        picked={picked.auctionId}
        onPick={setPickedId}
        rest={listed.total - listed.auctions.length}
        more={listed.more}
      />
    </TileSheet>
  );
}

function PickedAuction({ auction }: { readonly auction: ValueMethodMissedAuctionWire }) {
  const { businesses, nameOf } = useHomeBusinesses();
  const nameOfTone: NameOfTone = (tone, businessId) => {
    switch (tone) {
      case 'winning':
        return auction.winner === null ? '실제 낙찰' : `${firmNameOf(auction.winner.name)} 낙찰`;
      case 'floor':
        return '하한';
      case 'eatbid':
        return RECOMMENDED_NAME;
      case 'mine':
        return businesses.length === 1 || businessId === null ? '내 값' : nameOf(businessId);
    }
  };
  return (
    <div className='grid gap-3 tabular-nums'>
      <p data-slot='picked-facts' className='flex-wrap gap-x-3.5'>
        <span>
          <FlowText>{dateText(kstDateTextOf(instantMilliseconds(auction.openedAt)))}</FlowText>
        </span>
        {auction.bidderCount === null ? null : (
          <span>
            <FlowText>{`${formatCount(auction.bidderCount, '곳')} 참여`}</FlowText>
          </span>
        )}
        <span>
          <FlowText>{`기초금액 ${formatWon(wholeWon(auction.baseAmount.amount))}`}</FlowText>
        </span>
      </p>
      {/* 판 머리는 `✕` 자리만큼 오른쪽을 비운다. 자는 그 아래에 서므로 판 폭을 다 쓴다. */}
      <div className='lg:-mr-10.5'>
        <ValueGauge gauge={valueGauge(auction)} nameOf={nameOfTone} />
      </div>
    </div>
  );
}
