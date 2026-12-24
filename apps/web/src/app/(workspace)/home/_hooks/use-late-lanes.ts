/**
 * @module 책임: 수집이 늦어 소식을 읽지 못한 갈래를 준다. 칸이 `0건`이나 `아직 없다`고 말해도 되는지를 이것으로 정한다(`isUnread`). `수집 늦음` 표지가 뜨지 않는
 * 밤에도 읽지 못한 갈래는 여기에 있다.
 */
'use client';

import { unreadLanes, type IntakeLane } from '../_utils/intake-mark';
import { useIntakeMarks } from './use-intake-marks';

/** 두 갈래를 제때 반영했거나 표지를 아직 못 읽었으면 비어 있다. */
export function useLateLanes(): readonly IntakeLane[] {
  return unreadLanes(useIntakeMarks());
}
