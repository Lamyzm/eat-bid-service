/** @module 책임: 자료 판 머리의 수집 글 — 마지막 수집이 언제였고 새 줄이 어디에 붙는지, 수집이 늦으면 어느 시각까지 반영했는지 — 을 그린다. */
'use client';

import { presentIntakeHeader } from '@/capabilities/live-intake';

import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { lateIntake, lateSentence, type IntakeLane } from '../_utils/intake-mark';

const NEW_ON_TOP: Readonly<Record<IntakeLane, string>> = {
  notices: '새 공고는 맨 위에 올라와요',
  results: '새 결과는 맨 위에 올라와요'
};

export function CollectedLine({ lane }: { readonly lane: IntakeLane }) {
  const marks = useIntakeMarks();
  const late = lateIntake(marks, lane);
  if (late !== null) return <p>{lateSentence(late, lane)}</p>;
  const { lane: collected } = presentIntakeHeader({
    noun: lane === 'notices' ? '공고' : '결과',
    lane,
    status: marks,
    showCollecting: false,
    batch: null,
    queued: 0,
    outside: 0,
    reload: false,
    paused: false
  });
  return (
    <p className='tabular-nums'>
      {collected.text}, {NEW_ON_TOP[lane]}
    </p>
  );
}
