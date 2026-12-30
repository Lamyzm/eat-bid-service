/**
 * @module 책임: 고른 사업장의 이번 값 — 비율과 금액, 이미 넣었으면 넣은 값 — 을 접힌 첫 칸에 크게 그린다. 금액 복사는 클립보드에 숫자를 넣을 뿐이고 eaT에는
 * 아무것도 보내지 않는다(AGENTS 8).
 */
import { formatValuePercent } from '@/shared/lib/number-format';
import { CopyValue } from '@/shared/ui/copy-value';
import { TileActions, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { wonDigits, wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { OwnValue } from '../utils/own-values';
import { offerOf } from '../utils/standing';

/** 칸이 파래서 복사 표시를 칸 글자색으로 뒤집는다. */
const COPY =
  'pressable inline-flex h-10 cursor-pointer items-center gap-2 rounded-focus max-lg:h-11 [&_[data-slot=copy-chip]]:rounded-badge [&_[data-slot=copy-chip]]:bg-tile-ink [&_[data-slot=copy-chip]]:px-2.5 [&_[data-slot=copy-chip]]:py-1.5 [&_[data-slot=copy-chip]]:text-table [&_[data-slot=copy-chip]]:text-tile-ground hover:[&_[data-slot=copy-chip]]:bg-tile-ink/85';

export function StandingValue({
  value: { name, bid, eatbid },
  copyable,
  roomForBid
}: {
  readonly value: OwnValue;
  /** 마감이 지난 공고의 금액은 넣을 데가 없어 복사를 두지 않는다. */
  readonly copyable: boolean;
  /** 넣은 사업장이 하나라도 있으면 사업장을 바꿔도 아래가 밀리지 않게 넣은 값의 자리를 늘 둔다. */
  readonly roomForBid: boolean;
}) {
  const offer = offerOf(eatbid);
  return (
    <section
      data-slot='standing-value'
      className='mb-auto shrink-0 border-t border-tile-line pt-3 tabular-nums'
    >
      <h3 className='flex items-baseline gap-2 font-semibold'>
        <span className='truncate text-control'>{name}</span>
        <span className='shrink-0 text-label text-tile-sub'>{offer.name}</span>
      </h3>
      <TileNumber>{offer.text}</TileNumber>
      {/* 금액이 없어도 높이를 남긴다. 사업장을 바꿀 때 아래 단계가 오르내리지 않는다. */}
      <div className='flex h-10 items-center text-heading font-bold max-lg:h-11'>
        {offer.amount === null ? null : copyable ? (
          <TileActions>
            {/* 금액이 바뀌면(사업장을 바꾸거나 값을 다시 읽으면) `복사됨`을 지운다. 남기면 클립보드에 든 앞 금액을 새 금액으로 읽는다. */}
            <CopyValue
              key={offer.amount}
              value={wonDigits(offer.amount)}
              label={`${offer.name} 금액`}
              className={COPY}
              chip
            >
              {wonText(offer.amount)}
            </CopyValue>
          </TileActions>
        ) : (
          wonText(offer.amount)
        )}
      </div>
      {roomForBid ? (
        <p className='flex h-7 items-center gap-2 text-control font-semibold'>
          {bid === null ? null : (
            <>
              <span className='mr-auto'>넣은 값</span>
              <span>{formatValuePercent(bid.rate.text)}</span>
              <span className='font-medium text-tile-sub'>{wonText(bid.amount)}</span>
            </>
          )}
        </p>
      ) : null}
    </section>
  );
}
