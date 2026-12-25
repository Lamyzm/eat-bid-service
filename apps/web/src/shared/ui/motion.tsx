/**
 * @module 책임: Motion 움직임을 화면에 싣는 유일한 입구다. provider(`LazyMotion`)와 화면이 쓰는 `m`·`AnimatePresence`·`LayoutGroup`, 같은
 * 곡선과 차례로 canvas를 그릴 `cubicBezier`·`frame`을 여기서만 내보내고, 이 파일과 기능 묶음 두 파일 밖에서 `motion`을 import하면 `lint:web-boundaries`가 막는다(ADR 0129 결정 5).
 */
'use client';

import { LazyMotion } from 'motion/react';

export { AnimatePresence, cancelFrame, cubicBezier, frame, LayoutGroup, m } from 'motion/react';
export type { Transition, Variants } from 'motion/react';

/**
 * 기능 묶음은 첫 그림 뒤에 따로 받는다. `animation`은 들어옴·나감·누름 같은 transform·opacity 움직임이고, `layout`은 목록 줄이 자리를
 * 바꾸는 layout 움직임(`domMax`)까지 더한다. 필요한 화면만 `layout`을 고른다.
 */
const FEATURES = {
  animation: () => import('./motion-features-animation').then((module) => module.default),
  layout: () => import('./motion-features-layout').then((module) => module.default)
} as const;

/**
 * 홈·결과·공고 상세의 layout이 각자 올린다. 셸이나 루트에 올리지 않는다 — 움직임이 없는 화면까지 Motion을 싣게 된다. `strict`라 이 안에서
 * `m` 대신 `motion` 부품을 쓰면 오류가 난다(기능 묶음을 첫 그림에 통째로 싣는 길을 막는다). 움직임 줄이기 설정은 Motion 기본값(따르지
 * 않음)에 맡긴다(사장님 2026-12-12, #863).
 */
export function MotionProvider({
  features = 'animation',
  children
}: {
  readonly features?: keyof typeof FEATURES;
  readonly children: React.ReactNode;
}) {
  return (
    <LazyMotion features={FEATURES[features]} strict>
      {children}
    </LazyMotion>
  );
}
