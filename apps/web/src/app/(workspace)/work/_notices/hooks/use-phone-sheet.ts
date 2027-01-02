/**
 * @module 책임: 좁은 창에서 누른 공고의 카드와, 그 카드의 열림을 주소(`card`)로 갖는다. 줄을 누르면 방문 기록을 한 칸 쌓아, 휴대폰의 뒤로 가기가 화면을 떠나지 않고
 * 카드만 닫는다. 쌓고 지우는 규칙은 펼침판의 칸과 같다. 첫 화면의 목록과 펼친 칸의 목록이 함께 쓰지만 한 번에 한 목록만 서므로 주소를 쓰는 곳도 늘 하나다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';

import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlBehind } from '@/shared/lib/visit-history';
import { createTileHistory, isClosedBehind } from '@/shared/ui/expand-board/tile-history';

import { useNoticeSelection } from './use-notice-selection';
import type { NoticeRows } from './use-notice-rows';

const CARD_SEARCH_KEY = 'card';

const cardInAddress = () => new URLSearchParams(window.location.search).get(CARD_SEARCH_KEY);

export interface PhoneSheet {
  /** 누른 공고의 카드다. 누른 공고가 없거나 새 자료에서 빠졌으면 null이고, 그때는 판도 열지 않는다. */
  readonly card: NoticeRows['card'];
  readonly isOpen: boolean;
  readonly open: (noticeId: string) => void;
  readonly close: () => void;
}

/**
 * 누른 공고가 새 자료에서 빠지면, 열린 카드가 말없이 다른 학교의 금액으로 바뀌지 않게 닫고 주소에서도 지운다. 새로고침한 주소에 남은 카드도 그렇게 지워, 다음에 누른
 * 줄이 다시 방문 기록을 쌓는다.
 */
export function usePhoneSheet({ state, card }: NoticeRows): PhoneSheet {
  const { selectedId } = useNoticeSelection();
  const isGone =
    selectedId === null || (state.kind === 'ready' && card?.notice.auctionAttemptId !== selectedId);
  const [cardId, setCard] = useQueryState(CARD_SEARCH_KEY);
  // `setCard`는 바뀌지 않는다(nuqs). 이 부품이 사는 동안 규칙 하나가 누른 차례를 세운다.
  const [history] = useState(() =>
    createTileHistory<string>({
      write: (noticeId, mode) => setCard(noticeId, { history: mode }),
      back: () => historyBack(),
      current: cardInAddress,
      closedBehind: () => isClosedBehind(urlBehind(), window.location.href, CARD_SEARCH_KEY)
    })
  );
  useCloseOnBack(CARD_SEARCH_KEY, cardId !== null, () => {
    void setCard(null, { history: 'replace' });
  });
  useEffect(() => {
    if (cardId !== null && isGone) void history.close();
  }, [cardId, isGone, history]);
  return {
    card: isGone ? null : card,
    isOpen: cardId !== null && cardId === selectedId && !isGone,
    open: history.open,
    close: () => void history.close()
  };
}
