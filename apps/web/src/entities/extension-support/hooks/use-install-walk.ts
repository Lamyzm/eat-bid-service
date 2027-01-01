/**
 * @module 책임: 설치 안내에서 지금 보이는 단계와 그것을 바꾸는 길(번호·이전·다음·글쇠·스토어를 연 뒤 저절로 넘김)을 소유하고, 넘긴 뒤 초점과
 * 스크롤을 새 단계로 옮긴다. 어느 단계 다음에 무엇이 오는지는 `install-walk` 계산이 정한다(#1596).
 */
'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { ElapsedMilliseconds } from '@eatbid/domain';

import { atLeastQuery } from '@/shared/lib/breakpoints';
import { afterStoreTime } from '@/shared/lib/time-policy';

import {
  CHECK_STEP,
  nextWalk,
  previousWalk,
  WALK_START,
  walkTo,
  type InstallWalkState,
  type WalkLayout
} from '../utils/install-walk';

const AFTER_STORE: ElapsedMilliseconds = afterStoreTime;

const layoutNow = (): WalkLayout =>
  window.matchMedia(atLeastQuery('lg')).matches ? 'wide' : 'narrow';

const typing = (target: EventTarget | null) =>
  target instanceof Element && target.closest('input, textarea, select') !== null;

const shown = (item: Element) => item.getClientRects().length > 0;

/**
 * 누른 단추가 새 단계에서 사라지면 초점이 문서 맨 위로 떨어지고, 번호에서 화살표로 넘기면 초점이 옛 번호에 남는다. 두 경우만 옮긴다.
 * 번호에서 넘긴 사람은 새 번호로, 단추를 누른 사람은 새 단계의 답 단추 묶음으로 가고 답이 없는 단계면 번호로 간다.
 */
function keepFocus(root: HTMLElement) {
  const held = document.activeElement;
  const onStop = held?.matches('[data-slot="walk-stop"]') ?? false;
  if (held !== null && held !== document.body && shown(held) && !onStop) return;
  const firstShown = (selector: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find(shown);
  const answers = onStop ? undefined : firstShown('[data-slot="walk-answers"]');
  const target = answers ?? firstShown('[data-slot="walk-stop"][aria-current="step"]');
  target?.focus({ preventScroll: true });
}

export interface InstallWalkControls {
  readonly root: RefObject<HTMLElement | null>;
  readonly state: InstallWalkState;
  readonly move: (next: InstallWalkState | null) => void;
  /** 스토어를 새 탭으로 연 뒤 돌아올 단계(3번)로 넘겨 둔다. */
  readonly storeOpened: () => void;
}

export function useInstallWalk({
  active,
  started
}: {
  /** 화면에 보이는 동안만 글쇠를 듣는다. */
  readonly active: boolean;
  readonly started: boolean;
}): InstallWalkControls {
  const root = useRef<HTMLElement>(null);
  const [state, setState] = useState<InstallWalkState>({ ...WALK_START, started });
  /** 옮기기 전에 이 화면의 무언가에 초점이 있었는지다. 처음 연 화면이면 null이다. */
  const heldFocus = useRef<boolean | null>(null);

  const move = useCallback((next: InstallWalkState | null) => {
    if (next === null) return;
    heldFocus.current = root.current?.contains(document.activeElement) ?? false;
    setState(next);
  }, []);

  useEffect(() => {
    if (heldFocus.current === null || root.current === null) return;
    if (heldFocus.current) keepFocus(root.current);
    root.current.scrollIntoView({ block: 'start' });
  }, [state]);

  useEffect(() => {
    if (!active) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (typing(event.target)) return;
      if (event.key === 'ArrowRight') move(nextWalk(state, layoutNow()));
      if (event.key === 'ArrowLeft') move(previousWalk(state, layoutNow()));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, move, state]);

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const storeOpened = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => move(walkTo(CHECK_STEP)), AFTER_STORE);
  }, [move]);

  return { root, state, move, storeOpened };
}
