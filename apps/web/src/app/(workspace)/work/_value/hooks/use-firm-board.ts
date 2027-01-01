/** @module 책임: 사업장별 추천이 쓰는 것 — 지금 거름의 공고, 마감으로 묶은 날, 공고마다의 사업장 값 — 을 한 읽기 상태로 모은다. 첫 화면의 목록과 같은 조회라 새로 묻지 않는다. */
'use client';

import { useMemo } from 'react';

import type { OpenAuction } from '@/api/auctions';
import { useBusinessesEnd } from '@/app/(workspace)/work/_hooks/use-businesses';
import { useCountOn } from '@/app/(workspace)/work/_hooks/use-count-on';
import { useNoticeList, type NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { useNoticeOwn, type OwnOf } from '@/app/(workspace)/work/_hooks/use-notice-own';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import { groupNotices, type DayGroup } from '@/app/(workspace)/work/_utils/group-notices';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

export interface FirmBoard {
  readonly list: NoticeList;
  readonly noticeIds: readonly string[];
  /** 건수는 그날 마감하는 공고 전체의 수다. */
  readonly days: readonly DayGroup[];
  readonly ownOf: OwnOf;
}

const NONE: readonly OpenAuction[] = [];

/** @param firms 머리에서 고른 사업장이다. */
export function useFirmBoard(firms: readonly NoticeBusiness[]): ReadState<FirmBoard> {
  const registered = useBusinessesEnd();
  const read = useNoticeList();
  const notices = read.kind === 'ready' ? read.value.notices : NONE;
  const today = read.kind === 'ready' ? read.value.today : '';
  const ownOf = useNoticeOwn(notices, firms);
  const countOn = useCountOn(read.kind === 'ready' ? read.value.total : 0);
  const noticeIds = useMemo(
    () => notices.map(({ auctionAttemptId }) => auctionAttemptId),
    [notices]
  );
  const days = useMemo(() => groupNotices(notices, today, countOn), [notices, today, countOn]);
  // 사업장 이름을 모르면 표의 머리도 목록의 제목도 없다.
  if (registered.kind === 'failed') return { ...registered, subject: '사업장' };
  if (registered.kind === 'pending') return registered;
  return boardState(read, { noticeIds, days, ownOf });
}

function boardState(
  read: ReadState<NoticeList>,
  board: Pick<FirmBoard, 'noticeIds' | 'days' | 'ownOf'>
): ReadState<FirmBoard> {
  if (read.kind !== 'ready') return read;
  const owns = board.noticeIds.map(board.ownOf);
  const failed = owns.find((own) => own.kind === 'failed');
  // 일부 공고의 값만 못 읽었으면 그 칸이 `불러오지 못함`이라고 말한다. 하나도 못 읽었을 때만 칸 전체의 실패다.
  if (failed?.kind === 'failed' && !owns.some(({ kind }) => kind === 'ready' || kind === 'gone'))
    return { kind: 'failed', subject: RECOMMENDED_NAME, retry: failed.retry };
  return { ...read, value: { ...board, list: read.value } };
}
