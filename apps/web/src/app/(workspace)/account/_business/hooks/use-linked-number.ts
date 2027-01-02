/** @module 책임: 확장이 주소 조각에 실어 보낸 사업자번호를 한 번 받아 사업장 칸을 펼치고 조각을 지운다. */
'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { typedBusinessNumber } from '@/entities/business/utils/business-number-field';
import { useBoard } from '@/shared/ui/expand-board/expand-board';

import { businessNumberFromHash } from '../utils/business-register';
import { BUSINESS_TILE } from '../utils/tile';

/** `turn`은 받은 횟수다. 같은 번호를 다시 받아도 폼을 새로 세우게 한다. 아직 받지 않았으면 빈 번호다. */
export interface LinkedNumber {
  readonly number: string;
  readonly turn: number;
}

export function useLinkedNumber(): {
  readonly linked: LinkedNumber;
  /** 받은 번호를 등록했으면 비운다. 남겨 두면 칸을 접었다 펼 때 다시 선다. */
  readonly clearLinked: () => void;
} {
  const { open } = useBoard();
  const [linked, setLinked] = useState<LinkedNumber>({ number: '', turn: 0 });
  const take = useEffectEvent(() => {
    const businessNumber = businessNumberFromHash(window.location.hash);
    if (businessNumber === null) return;
    // 남겨 두면 등록 뒤 새로고침에 같은 번호가 다시 칸에 선다.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setLinked(({ turn }) => ({ number: typedBusinessNumber(businessNumber), turn: turn + 1 }));
    open(BUSINESS_TILE.id);
  });
  // 이미 열린 이 화면에서 주소 조각만 바뀌면(같은 문서 이동) 화면이 다시 붙지 않으므로 hashchange도 듣는다.
  useEffect(() => {
    const onHashChange = () => take();
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return {
    linked,
    // `turn`은 그대로 둔다. 바꾸면 쓰던 폼이 새로 서며 초점을 잃는다.
    clearLinked: () => setLinked(({ turn }) => ({ number: '', turn }))
  };
}
