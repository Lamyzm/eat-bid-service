/**
 * @module 책임: 펼친 목록 칸 — 왼쪽 공고 목록과 오른쪽 고른 공고 카드 — 를 잇는다. 좁은 창에서는 목록 위에 사업장을 고르는 파란 칸이 서고, 카드는 줄을 누를 때
 * 아래에서 올라오는 판이 된다.
 */
'use client';

import { useCallback, useEffect, useRef, type ReactNode } from 'react';

import { belowQuery } from '@/shared/lib/breakpoints';
import { Skeleton } from '@/shared/ui/skeleton';

import { useNoticeRows } from '../hooks/use-notice-rows';
import { useNoticeSelection } from '../hooks/use-notice-selection';
import { usePhoneSheet } from '../hooks/use-phone-sheet';
import { viewedId, type ViewedFirm } from '../utils/viewed-firm';
import { NoticeCard } from './notice-card';
import { NoticeSheet } from './notice-sheet';
import { PhoneCard } from './phone-card';
import { PhoneHead } from './phone-head';
import './notices.css';
import './notice-card.css';
import './phone-list.css';

/** 옆 카드에서 고른 사업장이다. 다른 공고를 고르면 그 공고에서 먼저 설 사업장을 다시 정한다. */
export interface PickedBusiness {
  readonly noticeId: string;
  readonly businessId: string;
}

export function NoticesFull({
  tools,
  otherAreas,
  firmNames,
  viewed,
  picked,
  onPick
}: {
  /** 목록 판의 머리다. */
  readonly tools: ReactNode;
  /** 거른 공고가 없을 때 카드 자리에 선다. */
  readonly otherAreas: ReactNode;
  /** 사업장마다의 값을 열로 세울 때 그 열 위에 선다. */
  readonly firmNames: ReactNode;
  /** 좁은 창에서 값을 보일 사업장이다. */
  readonly viewed: ViewedFirm;
  readonly picked: PickedBusiness | null;
  readonly onPick: (picked: PickedBusiness) => void;
}) {
  const { selectedId, select: keep, takeArrival } = useNoticeSelection();
  const rows = useNoticeRows();
  const { state, businesses, ownOf, shown } = rows;
  const list = state.kind === 'ready' ? state.value : null;
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const returning = useRef(selectedId !== null);
  const notice = shown === 'waiting' ? null : shown;
  const isGone = selectedId === null || (list !== null && notice?.auctionAttemptId !== selectedId);
  const { isOpen, open, close } = usePhoneSheet(selectedId, isGone);
  const toCard = useCallback(
    (id: string, keyboard: boolean) => {
      if (window.matchMedia(belowQuery('lg')).matches) open(id);
      else if (keyboard) heading.current?.focus();
    },
    [open]
  );
  const select = useCallback(
    (id: string, opened: boolean, keyboard: boolean) => {
      keep(id);
      if (opened) toCard(id, keyboard);
    },
    [keep, toCard]
  );
  // 다른 칸을 보고 돌아왔을 때 고른 줄이 보이는 자리에서 다시 선다. `scrollIntoView`는 첫 Tab이 출발하는 자리까지 그 줄로 옮겨
  // `본문으로 건너뛰기`를 지나치게 하므로 상자만 움직인다.
  useEffect(() => {
    // 아직 고르지 않았으면 목록은 맨 위에서 시작한다.
    if (!returning.current) return;
    const box = scroll.current;
    const row = box?.querySelector(`[aria-current='true']`)?.closest('li');
    if (box && row) {
      const below = row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
      if (below > 0) box.scrollTop += below;
    }
  }, []);
  useEffect(() => {
    // 다른 칸의 목록에서 누른 공고다. 누른 줄은 칸과 함께 사라졌으므로 초점도 카드로 간다.
    if (takeArrival() && selectedId !== null) toCard(selectedId, true);
  }, [takeArrival, toCard, selectedId]);

  const card =
    notice === null || list === null
      ? null
      : {
          notice,
          own: ownOf(notice.auctionAttemptId),
          firms: businesses.length,
          today: list.today,
          asOf: list.asOf
        };
  const none = list !== null && list.notices.length === 0;
  const isFailed = state.kind === 'failed';
  const side = () => {
    if (isFailed) return null;
    if (none) return otherAreas;
    return (
      <aside data-slot='notice-card' aria-label='고른 공고'>
        {card === null ? (
          (state.kind === 'pending' || shown === 'waiting') && <CardWaiting />
        ) : (
          <NoticeCard
            {...card}
            heading={(title) => (
              <h3 ref={heading} tabIndex={-1}>
                {title}
              </h3>
            )}
            pickedId={picked?.noticeId === card.notice.auctionAttemptId ? picked.businessId : null}
            onPick={(businessId) => onPick({ noticeId: card.notice.auctionAttemptId, businessId })}
          />
        )}
      </aside>
    );
  };
  return (
    <div data-slot='notices-full' data-alone={isFailed || list?.openTotal === 0 || undefined}>
      <PhoneHead rows={rows} viewed={viewed} />
      <NoticeSheet
        rows={rows}
        viewed={viewed}
        tools={tools}
        firmNames={firmNames}
        onSelect={select}
        scroll={scroll}
      />
      {side()}
      {/* 줄에서 본 사업장의 값이 카드에서도 먼저 선다. 옆 카드에서 고른 사업장과는 따로다. */}
      <PhoneCard
        isOpen={isOpen}
        onClose={close}
        card={card === null || isGone ? null : { ...card, pickedId: viewedId(viewed) }}
      />
    </div>
  );
}

function CardWaiting() {
  return (
    <div data-slot='card-waiting' aria-busy='true'>
      <span className='sr-only'>고른 공고를 불러오는 중</span>
      <Skeleton className='h-9 w-48' />
      <Skeleton className='mt-2 h-5 w-4/5' />
      <Skeleton className='mt-6 h-28 w-full' />
      <Skeleton className='mt-6 min-h-40 w-full flex-1' />
    </div>
  );
}
