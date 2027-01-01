/**
 * @module 책임: 표에서 고른 사업장을 주소(`only`)로 읽고 바꾼다. 표에서 사업장을 고르면 방문 기록을 한 칸 쌓아 뒤로 가기가 표로 돌아오고, 이어서 다른 사업장을 고르면
 * 그 칸을 바꿔 끼운다. 여닫는 규칙은 펼침판의 칸과 같다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { useCloseOnBack } from '@/shared/lib/use-close-on-back';
import { historyBack, urlBehind } from '@/shared/lib/visit-history';
import { createTileHistory, isClosedBehind } from '@/shared/ui/expand-board/tile-history';

import { FIRM_SEARCH_KEY, firmInAddress } from '../utils/firm-address';

export interface FirmPick {
  /** 주소에 적힌 사업장이다. 이 계정의 사업장인지는 `firmView`가 본다. */
  readonly only: string | null;
  readonly pick: (businessId: string) => void;
  /** 표로 돌아간다. */
  readonly leave: () => void;
}

export function useFirmPick(): FirmPick {
  const [only, setOnly] = useQueryState(FIRM_SEARCH_KEY);
  // `setOnly`는 바뀌지 않는다(nuqs). 이 부품이 사는 동안 규칙 하나가 누른 차례를 세운다.
  const [history] = useState(() =>
    createTileHistory<string>({
      write: (businessId, mode) => setOnly(businessId, { history: mode }),
      back: () => historyBack(),
      current: firmInAddress,
      closedBehind: () => isClosedBehind(urlBehind(), window.location.href, FIRM_SEARCH_KEY)
    })
  );
  useCloseOnBack(FIRM_SEARCH_KEY, only !== null, () => {
    void setOnly(null, { history: 'replace' });
  });
  return { only, pick: history.open, leave: () => void history.close() };
}
