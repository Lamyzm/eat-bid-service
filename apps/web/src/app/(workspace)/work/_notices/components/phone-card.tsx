/** @module 책임: 좁은 창에서 목록의 공고를 누르면 아래에서 올라오는 카드다. 목록에서 본 사업장의 값으로 열리고, 여기서 바꿔 본 사업장은 닫으면 잊는다. */
'use client';

import { useState, type ComponentProps } from 'react';

import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';

import { NoticeCard } from './notice-card';

type Card = Omit<ComponentProps<typeof NoticeCard>, 'heading' | 'onPick'>;

export function PhoneCard({
  isOpen,
  onClose,
  card
}: {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** 아직 세울 공고를 모르면 null이고 판도 열지 않는다. */
  readonly card: Card | null;
}) {
  return (
    <Sheet open={isOpen && card !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      {/* 색 이름은 펼침판 안의 칸에만 걸린다. 그 밖에 그려지는 이 판에는 따로 단다. */}
      <SheetContent side='bottom' data-notice-sheet='' data-tile-tone='blue'>
        {card === null ? null : <Opened key={card.notice.auctionAttemptId} {...card} />}
      </SheetContent>
    </Sheet>
  );
}

function Opened({ pickedId, ...card }: Card) {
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
