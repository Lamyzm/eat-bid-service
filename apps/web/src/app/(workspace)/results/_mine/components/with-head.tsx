/**
 * @module 책임: 장부를 못 읽은 `내 공고` 상태(권한 없음·실패·사업장 없음)를 머리 판(제목·보기 탭) 아래에 세운다 — 다른 공고 탭으로 가는
 * 길이 남는다(시안 R3 `불러오기 실패`).
 */
import type { ReactNode } from 'react';

import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';

export function WithHead({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <ResultsHead tab='mine' meta={null} />
      {children}
    </>
  );
}
