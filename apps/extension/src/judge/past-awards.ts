/**
 * @module 책임: `이 학교 지난 낙찰` 칸이 보일 줄(개찰일, 낙찰 업체, 기초금액 대비 %)을 패널 공고 기록에서 고르고 화면 표기로 바꾸는 규칙을 소유한다.
 * 어느 공고를 싣는지(하한율이 같은 최근 다섯 건)는 서버가 정한다(#1389).
 */
import type { PanelPastAwardsWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import type { PanelNoticeFact } from './server-facts';
import { fixedRate } from './value-gap';

export interface PastAwardLine {
  readonly day: string;
  readonly winner: string;
  readonly percent: string;
}

/** `pending`은 아직 묻는 중이라 칸의 자리만 지킨다. `none`은 하한율이 같은 낙찰이 없다는 서버의 답이다. */
export type PastAwards =
  | { readonly state: 'pending' }
  | { readonly state: 'none' }
  | { readonly state: 'rows'; readonly latest: PastAwardLine; readonly rest: readonly PastAwardLine[] };

const UNKNOWN_FIRM = '업체 이름 모름';

function line(row: PanelPastAwardsWire['rows'][number], today: Temporal.PlainDate): PastAwardLine {
  return {
    day: dayText(Temporal.Instant.from(row.openedAt).toZonedDateTimeISO('Asia/Seoul').toPlainDate(), today),
    winner: row.winnerName ?? UNKNOWN_FIRM,
    percent: fixedRate(row.value.rate.value),
  };
}

/** 묻지 못했거나 기관·하한율을 모르는 공고면 null이고 칸을 두지 않는다. 없음과 모름을 같은 글로 말하지 않는다(AGENTS 3). */
export function pastAwards(fact: PanelNoticeFact | undefined, today: Temporal.PlainDate): PastAwards | null {
  if (fact === undefined) return { state: 'pending' };
  if (fact.kind !== 'answered' || !('pastAwards' in fact.response) || fact.response.pastAwards === null) return null;
  const [latest, ...rest] = fact.response.pastAwards.rows.map((row) => line(row, today));
  return latest === undefined ? { state: 'none' } : { state: 'rows', latest, rest };
}
