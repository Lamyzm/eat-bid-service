/**
 * @module 책임: 명단이 나오기 전의 이 공고에서 사업장마다 넣은 값과 추천을 돌려준다. 명단이 나온 공고는 지난 회차 가운데 하나라 null이다.
 */
'use client';

import { useMemo } from 'react';

import { valuesBefore, type OwnValue } from '../_utils/own-values';
import { useOutcome } from './use-outcome';
import { useStanding } from './use-standing';

/** 결과를 아직 읽지 못했을 때도 null이다. */
export function useValuesBefore(): readonly OwnValue[] | null {
  const outcome = useOutcome();
  const { businesses } = useStanding();
  const before =
    outcome.kind === 'ready' && outcome.value.state !== 'opened' ? outcome.value : null;
  return useMemo(
    () => (before === null ? null : valuesBefore(before.beforeOpening, businesses)),
    [before, businesses]
  );
}
