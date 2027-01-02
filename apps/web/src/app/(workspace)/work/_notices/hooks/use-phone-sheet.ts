/**
 * @module 책임: 좁은 창에서 올라온 카드의 열림을 주소(`card`)로 갖는다. 줄을 누르면 방문 기록을 한 칸 쌓아, 휴대폰의 뒤로 가기가 화면을 떠나지 않고 카드만 닫는다.
 * 쌓고 지우는 규칙은 펼침판의 칸과 같다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useEffect, useState } from 'react';

import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlBehind } from '@/shared/lib/visit-history';
import { createTileHistory, isClosedBehind } from '@/shared/ui/expand-board/tile-history';

const CARD_SEARCH_KEY = 'card';

const cardInAddress = () => new URLSearchParams(window.location.search).get(CARD_SEARCH_KEY);

export interface PhoneSheet {
  readonly isOpen: boolean;
  readonly open: (noticeId: string) => void;
  readonly close: () => void;
}

/**
 * @param selectedId 누른 공고다.
 * @param isGone 누른 공고가 없거나, 새 자료에서 빠졌다. 열린 카드가 말없이 다른 학교의 금액으로 바뀌지 않게 닫고 주소에서도 지운다. 새로고침한 주소에 남은
 * 카드도 그렇게 지워, 다음에 누른 줄이 다시 방문 기록을 쌓는다.
 */
export function usePhoneSheet(selectedId: string | null, isGone: boolean): PhoneSheet {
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
    isOpen: cardId !== null && cardId === selectedId && !isGone,
    open: history.open,
    close: () => void history.close()
  };
}
