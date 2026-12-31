/** @module 책임: 다시 보기가 설 너비가 있는 창인지 알린다. 번호 칸·그림·명단이 나란히 서야 해서 좁은 창은 공고 상세를 연다. */
'use client';

import { atLeastQuery } from '@/shared/lib/breakpoints';
import { mediaHook } from '@/shared/lib/media-hook';

export const useReplayRoom = mediaHook(atLeastQuery('lg'), true);
