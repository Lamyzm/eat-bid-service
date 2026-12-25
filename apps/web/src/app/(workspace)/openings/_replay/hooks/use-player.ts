/** @module 책임: 재생기에서 화면이 쓰는 값 하나를 읽는다. 재생기는 장마다 알리지만 그 값이 바뀔 때만 다시 그린다. */
'use client';

import { useMemo, useSyncExternalStore } from 'react';

import type { Player } from '../utils/player';
import { steady } from '../utils/steady';

/** @param select 모듈에 둔 함수이거나 붙들어 둔 함수여야 한다. 그릴 때마다 새로 만들면 다시 듣는다. */
export function usePlayer<Value>(
  player: Player,
  select: (player: Player) => Value,
  isSame: (left: Value, right: Value) => boolean = Object.is
): Value {
  const read = useMemo(() => steady(() => select(player), isSame), [player, select, isSame]);
  return useSyncExternalStore(player.subscribe, read, read);
}
