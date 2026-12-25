/** @module 책임: 공식 Sidebar가 좁은 화면에서 Sheet로 갈아 끼울지 고르는 md 경계 판정을 matchMedia 구독 하나로 제공한다. */
'use client';
import { belowQuery } from './breakpoints';
import { mediaHook } from './media-hook';

/**
 * 공식 shadcn Sidebar가 부르는 이름을 그대로 둔다. 화면은 보이고 숨기기를 이 hook이 아니라 `hidden md:block`으로 한다. 서버는 폭을 모르므로 넓은 배치로
 * 그린다.
 */
export const useIsMobile = mediaHook(belowQuery('md'), false);
