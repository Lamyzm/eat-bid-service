/** @module 책임: 첫 칸의 자리에 단계에 맞는 칸을 세운다 — 명단이 나왔으면 등수와 명단, 그 전이거나 유찰이면 시간과 단계다. 같은 이름의 칸이라 펼친 채로 단계가 바뀌어도 펼쳐져 있다. */
'use client';

import { ProgressTile } from '../_progress/components/progress-tile';
import { RosterTile } from '../_roster/components/roster-tile';
import { useOutcome } from '../_hooks/use-outcome';
import { stageOf } from '../_utils/stage';

export function NoticeTile() {
  const outcome = useOutcome();
  if (outcome.kind === 'ready' && stageOf(outcome.value) !== 'opened')
    return <ProgressTile outcome={outcome.value} />;
  return <RosterTile />;
}
