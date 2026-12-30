/**
 * @module 책임: 소식을 읽지 못한 갈래와, 지금 건수를 읽은 때의 표지를 준다. 칸이 `0건`이나 `아직 없다`고 말해도 되는지를 이것으로 정한다(`isUnread`). `수집 늦음` 표지가 뜨지 않는
 * 밤에도 읽지 못한 갈래는 여기에 있다. 수집이 다시 돌면 표지가 먼저 오고 새 건수는 그 뒤에 읽는다. 새 건수를 읽을 때까지는 앞 표지에서 못 읽은 갈래도 함께 줘,
 * `–`가 `0건`을 거치지 않고 새 건수가 된다. 언제까지 수집했는지도 그동안은 앞 표지의 시각과 갈래로 말해, 그 글이 새 건수와 한 번에 바뀐다.
 */
'use client';

import { useState } from 'react';

import { isBehind, unreadLanes, type BuiltRead, type IntakeLane } from '../_utils/intake-mark';
import { useIntakeMarks } from './use-intake-marks';

type Marks = ReturnType<typeof useIntakeMarks>;

export interface Unread {
  /** 두 갈래를 제때 반영했거나 표지를 아직 못 읽었으면 비어 있다. */
  readonly lanes: readonly IntakeLane[];
  /** 지금 보이는 건수를 읽은 때의 표지와 그때 못 읽은 갈래다. 언제까지 수집했는지를 이 둘로 말한다. */
  readonly counted: { readonly marks: Marks; readonly lanes: readonly IntakeLane[] };
}

/** `reads`는 건수를 센 응답들이다. 아직 없으면 null이다. 하나라도 표지보다 뒤처졌으면 새 건수를 기다린다. */
export function useUnread(...reads: readonly (BuiltRead | null)[]): Unread {
  const marks = useIntakeMarks();
  const [readWith, setReadWith] = useState(marks);
  const isWaiting = reads.some((read) => read !== null && isBehind(read, marks));
  if (!isWaiting && readWith !== marks) setReadWith(marks);
  const lanes = unreadLanes(marks);
  if (!isWaiting || marks === null || readWith === null)
    return { lanes, counted: { marks, lanes } };
  const countedLanes = unreadLanes(readWith);
  return {
    lanes: [...new Set([...countedLanes, ...lanes])],
    // `어제`인지는 지금 날짜로 말한다. 어제 읽은 홈을 켜 두고 오늘 돌아왔을 수 있다.
    counted: { marks: { ...readWith, asOf: marks.asOf }, lanes: countedLanes }
  };
}
