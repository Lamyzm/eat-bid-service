/**
 * @module 책임: 업체에 카톡으로 보낼 것을 고르고 글을 복사하는 칸이다. 통화 화면과 업체 한 곳 화면이 함께 쓴다(#1737). 글은 운영자가 카톡에 붙여 넣어 보내고,
 * 이 칸은 아무것도 보내지 않는다.
 */
'use client';

import { useId, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useKakaoCopy } from '../hooks/use-kakao-copy';
import { useRecordLink } from '../hooks/use-record-link';
import { useSiteOrigin } from '../hooks/use-site-origin';
import { kakaoMessage, messageText, type KakaoMessage } from '../utils/kakao-message';
import { LinkStanding } from './link-standing';
import { PickTile } from './pick-tile';

interface KakaoPanelProps {
  readonly supplierPartyId: string;
  /** eaT에 적힌 상호 그대로다. 모르면 null이다. */
  readonly firmLabel: string | null;
  readonly className?: string;
}

export function KakaoPanel({ supplierPartyId, firmLabel, className }: KakaoPanelProps) {
  const titleId = useId();
  const origin = useSiteOrigin();
  const link = useRecordLink(supplierPartyId);
  const { copying, copied, copy } = useKakaoCopy(supplierPartyId);
  const [picks, setPicks] = useState({ record: true, manual: true });
  const canSendRecord = link.kind !== 'no-record';
  const sending = { ...picks, record: picks.record && canSendRecord };
  const messageWith = (recordToken: string | null) =>
    kakaoMessage({ firmLabel, picks: sending, origin, recordToken });
  const message = messageWith(link.kind === 'ready' ? (link.link?.token ?? null) : null);
  const isCopied = message !== null && copied === messageText(message);
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col rounded-panel bg-panel px-4 py-4', className)}
    >
      <h2 id={titleId} className='text-body font-bold'>
        카톡으로 보내기
      </h2>
      <div className='mt-2.5 grid grid-cols-2 gap-2'>
        <PickTile
          label='투찰 기록'
          checked={sending.record}
          disabled={!canSendRecord}
          onCheckedChange={(record) => setPicks({ ...picks, record })}
        />
        <PickTile
          label='사용 설명서'
          checked={sending.manual}
          onCheckedChange={(manual) => setPicks({ ...picks, manual })}
        />
      </div>
      <Preview message={message} />
      <LoadingButton
        className='mt-3 h-11 w-full bg-ink-1 text-panel hover:bg-ink-2'
        loading={copying}
        loadingLabel='복사하는 중'
        disabled={message === null}
        onClick={() =>
          copy({
            withRecord: sending.record,
            compose: (recordToken) => {
              const composed = messageWith(recordToken);
              return composed === null ? '' : messageText(composed);
            }
          })
        }
      >
        {isCopied ? '복사했어요' : '글 복사'}
      </LoadingButton>
      <span role='status' className='sr-only'>
        {isCopied ? '보낼 글을 복사했어요' : ''}
      </span>
      {/* 기한이 생기거나 사라져도 아래 칸이 밀리지 않게 두 줄까지의 높이를 잡아 둔다. */}
      <div className='mt-1 -mb-2 flex min-h-11 items-center justify-between gap-2 text-label text-ink-2'>
        <LinkStanding supplierPartyId={supplierPartyId} state={link} />
      </div>
    </section>
  );
}

/** 넷째 줄까지의 높이를 잡아 두어, 하나를 빼도 `글 복사`가 누르던 자리에서 움직이지 않는다. */
function Preview({ message }: { readonly message: KakaoMessage | null }) {
  return (
    <div className='mt-3 min-h-21 text-label leading-normal text-ink-2'>
      {message === null ? (
        <p>보낼 것을 하나 이상 골라 주세요.</p>
      ) : (
        <>
          <p className='wrap-anywhere'>{message.greeting}</p>
          <p>{message.intro}</p>
          {message.links.map(({ name, address }) => (
            <p key={name} className='truncate'>
              {name} {address}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
