/**
 * @module 책임: 표, 사업장별 목록, 첫 화면을 오갈 때 누른 단추가 사라지면 초점을 그 사업장의 이름으로 옮긴다. 다른 곳으로 간 초점은 빼앗지 않는다.
 */
'use client';

import { useCallback, useEffect, useRef } from 'react';

import { useBoard } from '@/shared/ui/expand-board/expand-board';

import type { FirmView } from '../utils/firm-view';
import { VALUE_TILE } from '../utils/tile';

/** 사업장 이름의 단추는 표의 머리, 사업장 목록, 첫 화면의 이름 줄 어디에서나 이 이름으로 찾는다(`data-firm`). */
function focusFirm(box: ParentNode | null, businessId: string) {
  // 누른 것이 사라지면 브라우저가 초점을 body로 돌린다. 그 밖에 있으면 사용자가 옮긴 것이다.
  if (document.activeElement !== document.body) return;
  box
    ?.querySelector<HTMLElement>(`[data-firm='${CSS.escape(businessId)}']`)
    ?.focus({ preventScroll: true });
}

/** 펼친 칸 안에서 표와 사업장별 목록을 오갈 때다. 사업장 이름이 모인 곳에 돌려준 ref를 단다. */
export function useFirmFocus(view: FirmView): (names: HTMLElement | null) => void {
  const { isEntering } = useBoard();
  const names = useRef<HTMLElement | null>(null);
  const now = view.kind === 'firm' ? view.businessId : null;
  // 주소로 바로 연 화면은 사용자가 아무것도 누르지 않았다. 초점은 문서 맨 앞에 둔다.
  const before = useRef<string | null | undefined>(isEntering ? now : undefined);
  useEffect(() => {
    const last = before.current;
    if (last === now) return;
    before.current = now;
    const target = now ?? last;
    if (target != null) focusFirm(names.current, target);
  }, [now]);
  return useCallback((element) => {
    names.current = element;
  }, []);
}

/** 첫 화면의 이름을 눌러 연 목록을 닫으면 그 이름으로 돌아온다. 두 화면이 번갈아 서므로 늘 붙어 있는 부품이 부른다. */
export function useNameFocus(view: FirmView): void {
  const isOpen = useBoard().openId === VALUE_TILE.id;
  const opened = useRef<string | null>(null);
  const businessId = view.kind === 'firm' ? view.businessId : null;
  useEffect(() => {
    if (isOpen) {
      opened.current = businessId;
      return;
    }
    if (opened.current === null) return;
    focusFirm(document.querySelector(`[data-slot='firm-names']`), opened.current);
    opened.current = null;
  }, [isOpen, businessId]);
}
