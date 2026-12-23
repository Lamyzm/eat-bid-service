/**
 * @module 책임: 고른 방식의 값이면 낙찰인 공고 판을 그린다. 위에는 고른 공고 하나의 값 자리와 차이가 그대로 있고, 아래 표에서 줄을 바꾸면 위가 따라 바뀐다.
 */
'use client';

import type { ValueMethod, ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';
import { useState } from 'react';

import { compareDecimals } from '@/shared/lib/decimal-sum';
import { formatCount, formatPercentPointGap, formatWon } from '@/shared/lib/number-format';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import { organizationNameOf } from '@/app/(workspace)/home/_utils/notices';
import type { MethodAuctions } from '../hooks/use-methods';
import { METHOD_COPY, wouldWinTitle } from '../utils/present-methods';
import { valueGaps, valueGauge, wholeWon, type NameOfTone } from '../utils/value-gauge';
import { AuctionsTable } from './auctions-table';
import { ValueGauge } from './value-gauge';

interface Choice {
  readonly method: ValueMethod;
  readonly auctionId: string;
}

export function AuctionsSheet({ listed }: { readonly listed: MethodAuctions }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  // 방식을 바꾸면 그 방식의 첫 공고부터 보인다. 판은 그대로 남아 값 자의 점과 숫자가 새 자리로 이어진다.
  const pickedId = choice?.method === listed.method ? choice.auctionId : null;
  const picked =
    listed.auctions.find((auction) => auction.auctionId === pickedId) ?? listed.auctions[0];
  const { name } = METHOD_COPY[listed.method];
  if (picked === undefined)
    return (
      <TileSheet title={wouldWinTitle(listed.method)} description='조건에 맞는 공고가 없어요'>
        {null}
      </TileSheet>
    );
  return (
    <TileSheet
      title={
        <NoticeName
          auctionId={picked.auctionId}
          organization={organizationNameOf(picked.organization.label)}
          className='text-section'
        />
      }
      resetKey={listed.method}
      description={<PickedAuction auction={picked} methodName={name} />}
    >
      <AuctionsTable
        auctions={listed.auctions}
        picked={picked.auctionId}
        onPick={(auctionId) => setChoice({ method: listed.method, auctionId })}
        rest={listed.total - listed.auctions.length}
        more={listed.more}
      />
    </TileSheet>
  );
}

function PickedAuction({
  auction,
  methodName
}: {
  readonly auction: ValueMethodMissedAuctionWire;
  readonly methodName: string;
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const nameOfTone: NameOfTone = (tone, businessId) => {
    switch (tone) {
      case 'winning':
        return auction.winner === null ? '실제 낙찰' : `${firmNameOf(auction.winner.name)} 낙찰`;
      case 'floor':
        return '하한';
      case 'eatbid':
        return methodName;
      case 'mine':
        return businesses.length === 1 || businessId === null ? '내 값' : nameOf(businessId);
    }
  };
  return (
    <div className='grid gap-2 tabular-nums'>
      <p data-slot='picked-facts' className='flex-wrap gap-x-3'>
        <span>
          <FlowText>{dayTitle(kstDateTextOf(instantMilliseconds(auction.openedAt)))}</FlowText>
        </span>
        {auction.bidderCount === null ? null : (
          <span>
            <FlowText>{`${formatCount(auction.bidderCount, '곳')} 참여`}</FlowText>
          </span>
        )}
        {auction.mine.length === 1 ? null : (
          <span>
            <FlowText>{`내 사업장 ${formatCount(auction.mine.length, '곳')}`}</FlowText>
          </span>
        )}
        <span>
          <FlowText>{`기초금액 ${formatWon(wholeWon(auction.baseAmount.amount))}`}</FlowText>
        </span>
      </p>
      {/* 판 머리는 `✕` 자리만큼 오른쪽을 비운다. 자는 그 아래에 서므로 판 폭을 다 쓴다. */}
      <div className='grid gap-2 lg:-mr-10.5'>
        <ValueGauge gauge={valueGauge(auction)} nameOf={nameOfTone} />
        <GapSentence auction={auction} />
      </div>
    </div>
  );
}

const STRONG = 'font-semibold text-ink-1';

/** 두 값의 거리 한 마디다. 소수 셋째 자리까지 같으면 `0.000%p 높고`가 아니라 같다고 말한다. */
function Gap({
  gap,
  from,
  toward,
  same
}: {
  readonly gap: string;
  readonly from: string;
  readonly toward: string;
  readonly same: string;
}) {
  if (compareDecimals(gap, '0') === 0) return same;
  return (
    <>
      {from}{' '}
      <b className={STRONG}>
        <FlowText>{formatPercentPointGap(gap)}</FlowText>
      </b>{' '}
      {toward}
    </>
  );
}

function GapSentence({ auction }: { readonly auction: ValueMethodMissedAuctionWire }) {
  const { aboveFloor, belowWinning } = valueGaps(auction);
  return (
    <p className='text-ink-2'>
      {aboveFloor === null || belowWinning === null ? null : (
        <span className='max-lg:hidden'>
          <Gap gap={aboveFloor} from='하한보다' toward='높고' same='하한과 같고' />{' '}
          <Gap
            gap={belowWinning}
            from='실제 낙찰 값보다'
            toward='낮아요.'
            same='실제 낙찰 값과 같아요.'
          />{' '}
        </span>
      )}
      <span className='whitespace-nowrap'>
        eatbid 금액{' '}
        <b className={STRONG}>
          <FlowText>{formatWon(wholeWon(auction.methodValue.amount.amount))}</FlowText>
        </b>
      </span>
    </p>
  );
}
