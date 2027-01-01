/** @module 책임: `최근 1년` 칸에서 고른 달과 오른쪽 판의 묶음을 든다. 칸이 들고 있어 접었다 다시 펼쳐도 그대로다. */
'use client';

import { useState } from 'react';

/** 오른쪽 판에 세울 표다. */
export type YearSheetKind = 'businesses' | 'school';

export interface YearView {
  /** 고른 달(`2026-10`)이다. 고르지 않았으면 null이고 칸은 1년을 보인다. */
  readonly month: string | null;
  readonly pickMonth: (month: string | null) => void;
  readonly sheet: YearSheetKind;
  readonly pickSheet: (sheet: YearSheetKind) => void;
}

export function useYearView(): YearView {
  const [month, pickMonth] = useState<string | null>(null);
  const [sheet, pickSheet] = useState<YearSheetKind>('businesses');
  return { month, pickMonth, sheet, pickSheet };
}
