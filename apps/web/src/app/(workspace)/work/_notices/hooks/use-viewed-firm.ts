/**
 * @module 책임: 좁은 창에서 값을 보일 사업장 하나를 정하고 바꾼다. 목록의 공고는 그대로 두고 줄마다의 값만 바뀐다. 머리에서 좁힌 사업장 밖을 고를 때만 그
 * 좁힘을 풀어 목록의 거름도 전체 사업장의 것이 된다.
 */
'use client';

import {
  createContext,
  use,
  useCallback,
  useMemo,
  type Dispatch,
  type SetStateAction
} from 'react';

import {
  useBusinessesEnd,
  useNoticeBusinesses
} from '@/app/(workspace)/work/_hooks/use-businesses';
import { useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';
import type { ViewedFirm } from '../utils/viewed-firm';

const NONE: ViewedFirm = { kind: 'none' };

/** 고른 사업장과 그것을 바꾸는 함수다. 고르지 않았으면 null이다. 값은 `FirmChoice`가 갖는다. */
export const FirmChoiceContext = createContext<
  readonly [string | null, Dispatch<SetStateAction<string | null>>] | null
>(null);

/** 같은 사업장을 보는 동안 같은 객체다. 목록의 줄이 다시 그려지지 않는다. */
export function useViewedFirm(): ViewedFirm {
  const end = useBusinessesEnd();
  const { businesses: firms } = useNoticeBusinesses();
  const shown = useShownBusinesses();
  const { pick } = usePickedBusinesses();
  const choice = use(FirmChoiceContext);
  if (choice === null) throw new Error('보는 사업장은 FirmChoice 안에서만 고릅니다.');
  const [chosenId, setChosen] = choice;
  const choose = useCallback(
    (businessId: string) => {
      setChosen(businessId);
      // 주소가 다른 사업장으로 좁혀 놓았으면 그 사업장의 값을 읽지 않았다. 좁힌 것을 푼다.
      if (!shown.some((business) => business.businessId === businessId)) pick([]);
    },
    [setChosen, shown, pick]
  );
  // 고르지 않았으면 첫 사업장이다. 주소의 사업장이 등록한 곳이 아니면 보이는 사업장이 없다.
  const firm = shown.find(({ businessId }) => businessId === chosenId) ?? shown[0] ?? firms[0];
  return useMemo(() => {
    if (end.kind !== 'ready') return end;
    return firm === undefined ? NONE : { kind: 'firm', firms, firm, choose };
  }, [end, firms, firm, choose]);
}
