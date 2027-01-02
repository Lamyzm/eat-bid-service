/** @module 책임: 좁은 창에서 목록의 공고를 누르면 아래에서 올라오는 카드다. 목록에서 본 사업장의 값으로 열리고, 여기서 바꿔 본 사업장은 닫으면 잊는다. */
'use client';

import { useState, type ComponentProps } from 'react';

import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';

import type { PhoneSheet } from '../hooks/use-phone-sheet';
import { NoticeCard } from './notice-card';

export function PhoneCard({
  sheet: { card, isOpen, close },
  firmId
}: {
  readonly sheet: PhoneSheet;
  /** 목록에서 값을 보던 사업장이다. */
  readonly firmId: string | null;
}) {
  return (
    <Sheet open={isOpen && card !== null} onOpenChange={(next) => (next ? undefined : close())}>
      {/* 색 이름은 펼침판 안의 칸에만 걸린다. 그 밖에 그려지는 이 판에는 따로 단다. */}
      <SheetContent side='bottom' data-notice-sheet='' data-tile-tone='blue'>
        {card === null ? null : (
          <Opened key={card.notice.auctionAttemptId} {...card} pickedId={firmId} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function Opened({
  pickedId,
  ...card
}: Omit<ComponentProps<typeof NoticeCard>, 'heading' | 'onPick'>) {
  const [chosenId, choose] = useState<string | null>(null);
  return (
    <NoticeCard
      {...card}
      heading={(title) => <SheetTitle>{title}</SheetTitle>}
      pickedId={chosenId ?? pickedId}
      onPick={choose}
    />
  );
}
