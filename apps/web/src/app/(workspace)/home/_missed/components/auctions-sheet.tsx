/**
 * @module 책임: 고른 묶음(eatbid 값만·내 값만·둘 다 낙찰)의 공고 판을 그린다. 위에는 고른 공고 하나의 값 자리가 그대로 있고, 아래 표에서 줄을 바꾸면 위가 따라
 * 바뀐다.
 */
'use client';

import { useState, type ReactNode } from 'react';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatCount, formatWon } from '@/shared/lib/number-format';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import type { ComparedAuctions } from '../hooks/use-compared-auctions';
import { shortDay, wholeWon, type ComparedAuction } from '../utils/compared-auction';
import { valueGauge, type NameOfTone } from '../utils/value-gauge';
import { AuctionsTable } from './auctions-table';
import { ValueGauge } from './value-gauge';

export function AuctionsSheet({
  tabs,
  groupName,
  listed,
  listKey,
  rest
}: {
  readonly tabs: ReactNode;
  /** 고른 묶음의 이름이다. */
  readonly groupName: string;
  readonly listed: ComparedAuctions;
  /** 고른 묶음, 달, 사업장이다. 바뀌면 표가 맨 위부터 다시 보인다. */
  readonly listKey: string;
  /** 아직 읽지 않은 공고 수다. */
  readonly rest: number;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickedIn, setPickedIn] = useState(listKey);
  // 목록이 바뀌면 표가 첫 공고부터 다시 서므로 고른 공고도 함께 비운다. 남기면 아직 그리지 않은 줄일 때 표에 칠한 줄이 없고 방향키가 멈춘다.
  if (pickedIn !== listKey) {
    setPickedIn(listKey);
    setPickedId(null);
  }
  const picked =
    listed.auctions.find((auction) => auction.auctionId === pickedId) ?? listed.auctions[0];
  if (picked === undefined)
    return (
      <TileSheet lead={tabs} title='조건에 맞는 공고가 없어요'>
        {null}
      </TileSheet>
    );
  return (
    <TileSheet
      lead={tabs}
      resetKey={listKey}
      title={
        <NoticeName
          auctionId={picked.auctionId}
          organization={picked.organization}
          className='text-section'
        />
      }
      description={<PickedAuction auction={picked} />}
    >
      <AuctionsTable
        label={`${groupName}한 공고`}
        auctions={listed.auctions}
        picked={picked.auctionId}
        onPick={setPickedId}
        rest={rest}
        more={listed.more}
      />
    </TileSheet>
  );
}

function PickedAuction({ auction }: { readonly auction: ComparedAuction }) {
  const { businesses, nameOf } = useHomeBusinesses();
  const nameOfTone: NameOfTone = (tone, businessId) => {
    switch (tone) {
      case 'winning':
        return auction.winnerName === null ? '실제 낙찰' : `${firmNameOf(auction.winnerName)} 낙찰`;
      case 'floor':
        return '하한';
      case 'eatbid':
        return RECOMMENDED_NAME;
      case 'mine':
        return businesses.length === 1 || businessId === null ? '내 값' : nameOf(businessId);
    }
  };
  const facts = [
    `${shortDay(auction.openedOn)} ${auction.subject.text}`,
    ...(auction.bidderCount === null ? [] : [`${formatCount(auction.bidderCount, '곳')} 참여`]),
    `기초금액 ${formatWon(wholeWon(auction.baseAmount))}`
  ];
  return (
    <div className='grid gap-1 tabular-nums'>
      <p data-slot='picked-facts' className='truncate text-ink-2'>
        <FlowText>{facts.join(', ')}</FlowText>
      </p>
      <ValueGauge gauge={valueGauge(auction)} nameOf={nameOfTone} />
    </div>
  );
}
