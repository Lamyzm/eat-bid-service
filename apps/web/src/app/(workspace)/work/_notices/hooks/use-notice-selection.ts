/** @module 책임: 고른 공고를 첫 화면과 다른 칸의 목록이 함께 읽는 길을 준다. 값은 `NoticeSelection`이 갖는다. */
'use client';

import { createContext, use } from 'react';

export interface NoticeSelectionState {
  /** 누른 공고다. 누른 적이 없으면 null이고, 처음 세울 공고는 `useShownNotice`가 정한다. */
  readonly selectedId: string | null;
  readonly select: (id: string) => void;
  /** 넓은 창에서 다른 칸의 목록을 눌렀다. 첫 화면이 다시 서면 그 공고의 카드로 간다. */
  readonly arrive: (id: string) => void;
  /** 그렇게 온 것인지 한 번만 알려 준다. */
  readonly takeArrival: () => boolean;
}

export const NoticeSelectionContext = createContext<NoticeSelectionState | null>(null);

export function useNoticeSelection(): NoticeSelectionState {
  const selection = use(NoticeSelectionContext);
  if (selection === null) throw new Error('공고 목록은 NoticeSelection 안에서만 씁니다.');
  return selection;
}
