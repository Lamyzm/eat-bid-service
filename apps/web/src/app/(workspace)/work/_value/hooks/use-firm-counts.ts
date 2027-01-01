/**
 * @module 책임: 사업장마다 넣은 수와 추천 수의 읽기 상태를 정한다. 표와 목록의 줄은 값만 오면 서지만, 수는 넣은 기록까지 읽어야 말할 수 있다. 기록을 못 읽었을 때
 * 넣은 공고가 없다고 말하지 않는다.
 */
'use client';

import { useEnteredEnd } from '@/app/(workspace)/work/_hooks/use-entered';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';
import { firmCounts, type FirmCounts } from '../utils/present-firms';
import type { FirmBoard } from './use-firm-board';

/** 못 읽은 넣은 기록을 부르는 이름이다. */
const ENTERED = '넣은 공고';

export function useFirmCounts(
  board: ReadState<FirmBoard>,
  firms: readonly NoticeBusiness[]
): ReadState<FirmCounts> {
  const entered = useEnteredEnd();
  if (board.kind !== 'ready') return board;
  if (entered.kind === 'failed') return { ...entered, subject: ENTERED };
  const { noticeIds, ownOf, list } = board.value;
  const counts = firmCounts(
    { noticeIds, ownOf, total: list.total, hasMore: list.more !== null },
    firms
  );
  return entered.kind === 'pending' || counts === null
    ? { kind: 'pending' }
    : { ...board, value: counts };
}
