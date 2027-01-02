/**
 * @module 책임: 좁은 창에서 고른 사업장을 판보다 위에서 갖고 있는다. 첫 화면에서 고른 사업장이 펼친 칸 위에 올라온 카드에도 선다. 고른 공고와 따로 바뀌므로
 * `NoticeSelection`과 나눈다. 사업장을 바꿀 때 공고만 읽는 부품이 다시 그려지지 않는다.
 */
'use client';

import { useState, type ReactNode } from 'react';

import { FirmChoiceContext } from '../hooks/use-viewed-firm';

export function FirmChoice({ children }: { readonly children: ReactNode }) {
  const choice = useState<string | null>(null);
  return <FirmChoiceContext value={choice}>{children}</FirmChoiceContext>;
}
