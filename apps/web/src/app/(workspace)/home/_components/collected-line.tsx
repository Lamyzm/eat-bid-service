/**
 * @module 책임: 자료 판 머리의 수집 글을 그린다. 공고 판은 마지막 수집이 언제였고 새 줄이 어디에 붙는지 한 문장으로(`CollectedLine`), 결과 판은 수 옆에 시각만
 * (`CollectedAt`) 쓴다. 수집이 늦으면 둘 다 어느 시각까지 반영했는지 말한다.
 */
'use client';

import { presentIntakeLane } from '@/capabilities/live-intake';
import { FlowText } from '@/shared/ui/flow-number';

import { useIntakeMarks } from '../_hooks/use-intake-marks';
import {
  collectedAt,
  LANE_NOUN,
  lateIntake,
  lateSentence,
  type IntakeLane
} from '../_utils/intake-mark';

export function CollectedLine({ lane }: { readonly lane: IntakeLane }) {
  const marks = useIntakeMarks();
  const late = lateIntake(marks, lane);
  if (late !== null) return <p>{lateSentence(late, lane)}</p>;
  const collected = presentIntakeLane(marks?.[lane] ?? null, marks?.asOf ?? null, {
    showCollecting: false
  });
  return (
    <p className='tabular-nums'>
      <FlowText>{`${collected.text}, 새 ${LANE_NOUN[lane]}는 맨 위에 올라와요`}</FlowText>
    </p>
  );
}

export function CollectedAt({ lane }: { readonly lane: IntakeLane }) {
  const marks = useIntakeMarks();
  const late = lateIntake(marks, lane);
  return (
    <span className='tabular-nums'>
      <FlowText>
        {late === null
          ? `마지막 수집 ${collectedAt(marks, lane) ?? '–'}`
          : lateSentence(late, lane)}
      </FlowText>
    </span>
  );
}
