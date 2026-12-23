/** @module 책임: 최근 줄 목록의 새 줄을 읽는 동안 붙들었다가, 맨 위로 돌아오거나 단추를 누르면 보인다. 규칙은 `held-rows`가 갖고 여기서는 상태만 든다. */
'use client';

import { useCallback, useState } from 'react';

import {
  firstRows,
  receiveRows,
  showLatest,
  type HeldRows,
  type RowsRead
} from '../_utils/held-rows';

export interface HeldRowsControl<Row> {
  readonly held: HeldRows<Row>;
  readonly onReadingChange: (reading: boolean) => void;
  /** 기다리던 줄을 보이고 맨 위 줄로 초점을 옮긴다. */
  readonly showWaiting: () => void;
}

/** `rows`는 응답이 바뀔 때만 바뀌는 배열이어야 한다(조회의 값 그대로). `keyOf`는 모듈에 한 번 만든 함수다. */
export function useHeldRows<Row>(
  { scope, rows }: RowsRead<Row>,
  keyOf: (row: Row) => string
): HeldRowsControl<Row> {
  const [reading, setReading] = useState(false);
  const [held, setHeld] = useState(() => firstRows({ scope, rows }));
  // 새 응답은 그리는 동안 바로 반영한다(React "You Might Not Need an Effect"의 앞 값 견주기). effect로 미루면 옛 줄이 한 번 더 그려진다.
  if (rows !== held.latest.rows || scope !== held.latest.scope) {
    setHeld(receiveRows(held, { scope, rows }, keyOf, { reading }));
  }
  const onReadingChange = useCallback(
    (next: boolean) => {
      setReading(next);
      if (!next) {
        setHeld((current) =>
          current.waiting === 0 ? current : showLatest(current, keyOf, { moveFocus: false })
        );
      }
    },
    [keyOf]
  );
  const showWaiting = useCallback(
    () => setHeld((current) => showLatest(current, keyOf, { moveFocus: true })),
    [keyOf]
  );
  return { held, onReadingChange, showWaiting };
}
