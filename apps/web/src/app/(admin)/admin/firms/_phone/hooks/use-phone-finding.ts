/**
 * @module 책임: 전화할 곳에서 고른 업체의 번호 칸을 언제까지 세워 둘지 정한다. 번호가 정해져도 다른 칸에 적던 번호가 남아 있으면 그대로 두고, 모두 끝나면 알린다(#1685).
 */
'use client';

import { useEffect, useRef } from 'react';

import { usePhoneDrafts, type PhoneDrafts } from './use-phone-drafts';

/** @param missing 전화할 번호가 없어 찾아야 한다. */
export function usePhoneFinding(
  missing: boolean,
  /** 번호 칸이 다른 칸으로 바뀌었다. */
  onFound: () => void
): { readonly finding: boolean; readonly drafts: PhoneDrafts } {
  const drafts = usePhoneDrafts();
  const finding = missing || drafts.any;
  const wasFinding = useRef(finding);
  useEffect(() => {
    if (wasFinding.current && !finding) onFound();
    wasFinding.current = finding;
  }, [finding, onFound]);
  return { finding, drafts };
}
