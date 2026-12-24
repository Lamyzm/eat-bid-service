/**
 * @module 책임: 수집이 늦은 갈래를 준다. 칸이 `0건`이나 `아직 없다`고 말해도 되는지를 이것으로 정한다(`isUnread`). 수집이 다시 돌면 표지가 먼저 오고 새
 * 건수는 그 뒤에 읽는다. 새 건수를 읽을 때까지는 앞 표지의 늦음을 그대로 두어, `–`가 `0건`을 거치지 않고 새 건수가 된다.
 */
'use client';

import { useState } from 'react';

import { isBehind, lateLanes, type BuiltRead, type IntakeLane } from '../_utils/intake-mark';
import { useIntakeMarks } from './use-intake-marks';

/**
 * 늦지 않았거나 표지를 아직 못 읽었으면 비어 있다.
 *
 * @param read 건수를 센 응답이다. 아직 없으면 null이다.
 */
export function useLateLanes(read: BuiltRead | null): readonly IntakeLane[] {
  const marks = useIntakeMarks();
  const [readWith, setReadWith] = useState(marks);
  const isWaiting = read !== null && isBehind(read, marks);
  if (!isWaiting && readWith !== marks) setReadWith(marks);
  return lateLanes(isWaiting ? readWith : marks).map(({ lane }) => lane);
}
