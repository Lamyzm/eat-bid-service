/** @module 책임: 수집이 늦은 갈래를 준다. 칸이 `0건`이나 `아직 없다`고 말해도 되는지를 이것으로 정한다(`isUnread`). */
'use client';

import { lateLanes, type IntakeLane } from '../_utils/intake-mark';
import { useIntakeMarks } from './use-intake-marks';

/** 늦지 않았거나 표지를 아직 못 읽었으면 비어 있다. */
export function useLateLanes(): readonly IntakeLane[] {
  return lateLanes(useIntakeMarks()).map(({ lane }) => lane);
}
