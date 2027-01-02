/**
 * @module 책임: 좁은 창의 첫 화면 목록에만 있는 것 — 줄마다 값을 보일 사업장과, 접어 둔 뒤쪽 공고를 편 사실 — 을 갖는다. 목록은 다른 칸을 보는 동안 사라지므로, 돌아와도
 * 남게 목록보다 오래 사는 첫 화면의 칸이 부른다.
 */
'use client';

import { useCallback, useState } from 'react';

import type { ViewedFirm } from '../utils/viewed-firm';
import { useViewedFirm } from './use-viewed-firm';

export interface PhoneRows {
  readonly viewed: ViewedFirm;
  readonly isUnfolded: boolean;
  readonly unfold: () => void;
}

export function usePhoneRows(): PhoneRows {
  const viewed = useViewedFirm();
  const [isUnfolded, setUnfolded] = useState(false);
  const unfold = useCallback(() => setUnfolded(true), []);
  return { viewed, isUnfolded, unfold };
}
