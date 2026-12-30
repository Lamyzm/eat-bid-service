/**
 * @module 책임: 고른 사업장의 이번 값 — `eatbid 추천`(또는 전국 값)의 비율과 금액, 이미 넣었으면 넣은 값 — 을 접힌 첫 칸에 크게 그린다. 금액 복사는 클립보드에 숫자를 넣을 뿐이고
 * eaT에는 아무것도 보내지 않는다(AGENTS 8).
 */
import type { ReactNode } from 'react';

import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { formatValuePercent } from '@/shared/lib/number-format';
import { CopyValue } from '@/shared/ui/copy-value';
import { TileActions, TileNumber } from '@/shared/ui/expand-board/tile-face';

import {
  NATIONAL_MODEL,
  NATIONAL_NAME,
  RECOMMENDED_NAME
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { wonDigits, wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import type { EatbidCell, OwnValue } from '../utils/own-values';

/** 칸이 파래서 복사 표시를 칸 글자색으로 뒤집는다. 누르는 높이는 40px이다. */
const COPY =
  'inline-flex h-10 cursor-pointer items-center gap-2 rounded-focus text-heading font-bold tabular-nums [&_[data-slot=copy-chip]]:rounded-badge [&_[data-slot=copy-chip]]:bg-tile-ink [&_[data-slot=copy-chip]]:px-2.5 [&_[data-slot=copy-chip]]:py-1.5 [&_[data-slot=copy-chip]]:text-table [&_[data-slot=copy-chip]]:text-tile-ground';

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
  if (bid === null && eatbid.kind === 'none') return null;
  return (
    <section data-slot='standing-value' className='shrink-0 border-t border-tile-line pt-3'>
      <h3 className='truncate text-control font-semibold'>{name}</h3>
      <dl>
        <Offered cell={eatbid} copyable={copyable} />
        {roomForBid ? (
          <div className='flex h-7 items-center justify-between gap-3 text-control font-semibold tabular-nums'>
            {bid === null ? null : (
              <>
                <dt>넣은 값</dt>
                <dd>
                  {formatValuePercent(bid.rate.text)} · {wonText(bid.amount)}
                </dd>
              </>
            )}
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function Offered({ cell, copyable }: { readonly cell: EatbidCell; readonly copyable: boolean }) {
  switch (cell.kind) {
    case 'none':
      return null;
    case 'locked':
      return <Offer name={RECOMMENDED_NAME} main={NO_VALUE_WORD['outside-pass']} />;
    case 'not-computed':
      return <Offer name={RECOMMENDED_NAME} main={NO_VALUE_WORD['not-computed']} />;
    case 'value': {
      const { rate, amount } = cell.value;
      const name = cell.modelId === NATIONAL_MODEL ? NATIONAL_NAME : RECOMMENDED_NAME;
      return (
        <Offer name={name} main={formatValuePercent(rate.text)}>
          {copyable ? (
            <TileActions>
              <CopyValue value={wonDigits(amount)} label={`${name} 금액`} className={COPY} chip>
                {wonText(amount)}
              </CopyValue>
            </TileActions>
          ) : (
            <span className='text-heading font-bold tabular-nums'>{wonText(amount)}</span>
          )}
        </Offer>
      );
    }
  }
}

function Offer({
  name,
  main,
  children = null
}: {
  readonly name: string;
  readonly main: string;
  readonly children?: ReactNode;
}) {
  return (
    <div>
      <dt className='text-label font-semibold text-tile-sub'>{name}</dt>
      <dd>
        <TileNumber>{main}</TileNumber>
        {children}
      </dd>
    </div>
  );
}
