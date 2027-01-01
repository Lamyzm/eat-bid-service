/** @module 책임: 값을 보이지 못하는 까닭과 공고의 값을 읽지 못한 사정을 넣을 공고의 목록·카드·표가 같은 낱말로 적게 한다. */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import type { AbsentReason } from '@/entities/own-value/utils/own-value';

import type { NoticeOwn } from './notice-own';

export const absentText = (reason: AbsentReason): string => NO_VALUE_WORD[reason];

/** 공고의 값을 통째로 읽지 못한 사정이다. 값이 없는 것과 섞지 않는다. */
export const unreadText = (kind: Extract<NoticeOwn['kind'], 'gone' | 'failed'>): string =>
  kind === 'gone' ? '마감·취소' : '불러오지 못함';
