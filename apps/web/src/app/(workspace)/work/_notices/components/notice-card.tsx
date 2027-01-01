/** @module 책임: 고른 공고의 카드 — 학교와 공고의 사실, 마감과 고른 사업장의 값, 사업장마다의 값과 이 학교의 지난 기록 — 를 조립한다. 넓은 창의 옆 카드와 휴대폰의 아래 판이 함께 쓴다. */
'use client';

import type { ReactNode } from 'react';

import type { OpenAuction } from '@/api/auctions';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { cn } from '@/shared/lib/cn';
import { useServerNow } from '@/shared/lib/use-server-now';
import { buttonVariants } from '@/shared/ui/button';
import { ON_TILE } from '@/shared/ui/expand-board/on-tile';
import { Skeleton } from '@/shared/ui/skeleton';

import { schoolOf } from '@/app/(workspace)/work/_utils/present-notices';
import { useCardMode } from '../hooks/use-card-mode';
import { useSettled } from '../hooks/use-school-record';
import type { NoticeOwn, OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import { presentDeadline } from '../utils/present-deadline';
import { cardFacts } from '../utils/present-facts';
import { BusinessLines } from './business-lines';
import { CardRecords } from './card-records';
import { CardTop } from './card-top';
import { FrequentBidders } from './frequent-bidders';
import { PastWins } from './past-wins';

/** 자주 넣는 업체의 줄 수다. 나란히 설 때는 높이에 맞는 만큼만 보인다(notice-card.css). */
const BIDDERS = { tabs: 8, below: 8, both: 20 } as const;

export function NoticeCard({
  notice,
  title,
  own,
  standing,
  firms,
  today,
  asOf,
  onPick
}: {
  readonly notice: OpenAuction;
  /** 옆 카드와 아래 판의 제목 부품이 다르다. */
  readonly title: ReactNode;
  readonly own: NoticeOwn;
  /** 값을 크게 세울 사업장의 줄이다. */
  readonly standing: OwnLine | undefined;
  readonly firms: number;
  readonly today: string;
  readonly asOf: string;
  readonly onPick: (businessId: string) => void;
}) {
  const mode = useCardMode(firms);
  const now = useServerNow(asOf, 'minute');
  const settled = useSettled(notice);
  const isWaiting = settled.auctionAttemptId !== notice.auctionAttemptId;
  const organizationId = settled.organization?.organizationId ?? null;
  const deadline = presentDeadline(notice, today, now);
  const lines = own.kind === 'ready' ? own.lines : null;
  const { subject, isTitle, rest } = cardFacts(notice);
  return (
    <>
      <header data-slot='card-head'>
        {title}
        <p data-slot='card-facts' data-titled={isTitle || undefined}>
          <span title={subject}>{subject},</span>
          <span>{rest}</span>
        </p>
        <a
          href={EAT_SITE_URL}
          target='_blank'
          rel='noopener noreferrer'
          data-slot='card-eat'
          aria-label={`eaT에서 열기, 첫 화면이 새 창으로 열림 (${schoolOf(notice)})`}
          className={cn(buttonVariants(), ON_TILE)}
        >
          eaT에서 열기
        </a>
      </header>
      <CardTop
        deadline={deadline}
        now={now}
        asOf={asOf}
        own={own}
        standing={standing}
        floorRate={notice.floorRate?.value ?? null}
      />
      <CardRecords
        mode={mode}
        firms={firms}
        isWaiting={isWaiting}
        lines={
          lines === null ? (
            own.kind === 'waiting' ? (
              <Skeleton className='min-h-40 w-full flex-1' />
            ) : null
          ) : (
            <BusinessLines
              lines={lines}
              standing={standing}
              biddable={!deadline.isOver}
              isFixed={mode !== 'tabs'}
              onPick={onPick}
            />
          )
        }
        past={
          <PastWins
            organizationId={organizationId}
            floorRate={settled.floorRate?.value ?? null}
            lines={isWaiting ? null : lines}
            standing={standing}
          />
        }
        bidders={<FrequentBidders organizationId={organizationId} rows={BIDDERS[mode]} />}
      />
    </>
  );
}
