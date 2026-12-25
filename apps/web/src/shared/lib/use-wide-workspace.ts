/** @module 책임: 보조 패널이 본문 옆에 고정되는 xl 경계 분기와 서버 렌더 시 좁은 배치의 안정된 snapshot을 제공한다. 같은 경계를 workspace-layout.css의 @variant xl이 읽는다. */
'use client';
import { atLeastQuery } from './breakpoints';
import { mediaHook } from './media-hook';

export const useWideWorkspace = mediaHook(atLeastQuery('xl'), false);
