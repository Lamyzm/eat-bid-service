/**
 * @module 책임: 고른 사업장의 이번 값 — `eatbid 추천`(또는 전국 값)의 비율과 금액, 이미 넣었으면 넣은 값 — 을 접힌 첫 칸에 크게 그린다. 금액 복사는 클립보드에 숫자를 넣을 뿐이고
 * eaT에는 아무것도 보내지 않는다(AGENTS 8).
 */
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
    <section
      data-slot='standing-value'
      className='mb-auto shrink-0 border-t border-tile-line pt-3'
    >
      <h3 className='flex items-baseline gap-2 font-semibold'>
        <span className='truncate text-control'>{name}</span>
        {eatbid.kind === 'none' ? null : (
          <span className='shrink-0 text-label text-tile-sub'>{offerNameOf(eatbid)}</span>
        )}
      </h3>
      {eatbid.kind === 'none' ? null : <Offer cell={eatbid} copyable={copyable} />}
      {roomForBid ? (
        <p className='flex h-7 items-center justify-between gap-3 text-control font-semibold tabular-nums'>
          {bid === null ? null : (
            <>
              <span>넣은 값</span>
              <span>
                {formatValuePercent(bid.rate.text)} · {wonText(bid.amount)}
              </span>
            </>
          )}
        </p>
      ) : null}
    </section>
  );
}

type Offered = Exclude<EatbidCell, { readonly kind: 'none' }>;

function offerNameOf(cell: Offered): string {
  return cell.kind === 'value' && cell.modelId === NATIONAL_MODEL
    ? NATIONAL_NAME
    : RECOMMENDED_NAME;
}

/** 값이 아직 없어도 금액의 높이를 남긴다. 사업장을 바꿀 때 아래 단계가 오르내리지 않는다. */
function Offer({ cell, copyable }: { readonly cell: Offered; readonly copyable: boolean }) {
  return (
    <>
      <TileNumber>{mainOf(cell)}</TileNumber>
      <div className='flex h-10 items-center text-heading font-bold tabular-nums'>
        {cell.kind !== 'value' ? null : copyable ? (
          <TileActions>
            <CopyValue
              value={wonDigits(cell.value.amount)}
              label={`${offerNameOf(cell)} 금액`}
              className={COPY}
              chip
            >
              {wonText(cell.value.amount)}
            </CopyValue>
          </TileActions>
        ) : (
          wonText(cell.value.amount)
        )}
      </div>
    </>
  );
}

function mainOf(cell: Offered): string {
  switch (cell.kind) {
    case 'locked':
      return NO_VALUE_WORD['outside-pass'];
    case 'not-computed':
      return NO_VALUE_WORD['not-computed'];
    case 'value':
      return formatValuePercent(cell.value.rate.text);
  }
}
