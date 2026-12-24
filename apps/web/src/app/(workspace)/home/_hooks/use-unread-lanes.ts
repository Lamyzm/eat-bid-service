/**
 * @module 책임: 소식을 읽지 못한 갈래를 준다. 칸이 `0건`이나 `아직 없다`고 말해도 되는지를 이것으로 정한다(`isUnread`). `수집 늦음` 표지가 뜨지 않는
 * 밤에도 읽지 못한 갈래는 여기에 있다. 수집이 다시 돌면 표지가 먼저 오고 새 건수는 그 뒤에 읽는다. 새 건수를 읽을 때까지는 앞 표지에서 못 읽은 갈래도 함께 줘,
 * `–`가 `0건`을 거치지 않고 새 건수가 된다.
 */
'use client';

import { useState } from 'react';

import { isBehind, unreadLanes, type BuiltRead, type IntakeLane } from '../_utils/intake-mark';
import { useIntakeMarks } from './use-intake-marks';

/**
 * 두 갈래를 제때 반영했거나 표지를 아직 못 읽었으면 비어 있다.
 *
 * @param read 건수를 센 응답이다. 아직 없으면 null이다.
 */
export function useUnreadLanes(read: BuiltRead | null): readonly IntakeLane[] {
  const marks = useIntakeMarks();
  const [readWith, setReadWith] = useState(marks);
  const isWaiting = read !== null && isBehind(read, marks);
  if (!isWaiting && readWith !== marks) setReadWith(marks);
  const unread = unreadLanes(marks);
  return isWaiting ? [...new Set([...unreadLanes(readWith), ...unread])] : unread;
}
