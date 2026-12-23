/** @module 책임: 자료 판 머리의 수집 글 — 마지막 수집이 언제였고 새 줄이 어디에 붙는지, 수집이 늦으면 어느 시각까지 반영했는지 — 을 그린다. */
'use client';

import { presentIntakeLane } from '@/capabilities/live-intake';
import { FlowText } from '@/shared/ui/flow-number';

import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { LANE_NOUN, lateIntake, lateSentence, type IntakeLane } from '../_utils/intake-mark';

export function CollectedLine({
  lane,
  brief = false
}: {
  readonly lane: IntakeLane;
  /** 머리에 할 말이 더 있는 판이다. 수집 시각만 말한다. */
  readonly brief?: boolean;
}) {
  const marks = useIntakeMarks();
  const late = lateIntake(marks, lane);
  if (late !== null) return <p>{lateSentence(late, lane)}</p>;
  const collected = presentIntakeLane(marks?.[lane] ?? null, marks?.asOf ?? null, {
    showCollecting: false
  });
  return (
    <p className='tabular-nums'>
      <FlowText>
        {brief ? collected.text : `${collected.text}, 새 ${LANE_NOUN[lane]}는 맨 위에 올라와요`}
      </FlowText>
    </p>
  );
}
