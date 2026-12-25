/** @module 책임: 재생 단추가 지금 무엇을 하는 단추인지 읽는다. 명단을 받기 전에는 재생기가 없고, 받아도 같은 단추로 남아야 초점을 잃지 않는다. */
'use client';

import { useSyncExternalStore } from 'react';

import type { Player } from '../utils/player';

export type PlayState = 'playing' | 'ended' | 'paused';

export function usePlayState(player: Player | null): PlayState {
  const read = () => (player === null ? 'ended' : stateOf(player));
  return useSyncExternalStore(player?.subscribe ?? hearNothing, read, read);
}

const stateOf = ({ playing, ended }: Player): PlayState =>
  playing ? 'playing' : ended ? 'ended' : 'paused';

const hearNothing = () => () => {};
