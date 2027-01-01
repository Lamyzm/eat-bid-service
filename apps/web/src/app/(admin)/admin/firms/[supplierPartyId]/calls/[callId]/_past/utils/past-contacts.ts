/**
 * @module 책임: 끝난 통화와 따로 남긴 연락 기록을 한 줄기로 잇는다. 통화에서 적은 메모는 그 통화 줄에 붙여 같은 일이 두 번 보이지 않게 한다(#1693).
 */
import type { OperatorNote } from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { CHANNEL_TEXT } from '@/app/(admin)/admin/_notes/utils/present-note';
import { callerName } from '@/app/(admin)/admin/firms/_call-list/utils/call-standing';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-list/utils/contact-text';
import { compareInstants } from '@/shared/lib/instant-clock';
import { kstDayOf, pastDayName } from '@/shared/lib/kst-text';

import { DIFFICULTY_TEXT } from '@/app/(admin)/admin/firms/_call-list/utils/difficulty-text';

export interface PastContact {
  readonly key: string;
  /** `12월 30일`이나 `어제`다. */
  readonly day: string;
  /** `안 받음`이나 `문자·카톡`이다. */
  readonly what: string;
  /** 통화했거나 기록을 남긴 담당자다. */
  readonly who: string;
  readonly difficulties: string | null;
  readonly memo: string | null;
}

type Sheet = Pick<OperatorCallSheetV1Response, 'calls' | 'callers' | 'today'>;

function dayName(at: string, today: string): string {
  const day = kstDayOf(at);
  return day === today ? '오늘' : pastDayName(day, today);
}

/** 늦은 것이 먼저다. `callId`는 지금 보고 있는 통화라 지난 연락에서 뺀다. */
export function pastContacts(
  { calls, callers, today }: Sheet,
  notes: readonly OperatorNote[],
  callId: string
): readonly PastContact[] {
  const bodies = new Map(notes.map((note) => [note.noteId, note.body]));
  const inCalls = new Set(calls.map((call) => call.noteId));
  const ended = calls
    .filter((call) => call.callId !== callId)
    .map((call) => ({
      at: call.endedAt,
      contact: {
        key: `call-${call.callId}`,
        day: dayName(call.endedAt, today),
        what: call.result === null ? '결과 없이 끝남' : CALL_RESULT_TEXT[call.result],
        who: callerName(callers, call.principalId),
        difficulties:
          call.difficulties.length === 0
            ? null
            : call.difficulties.map((difficulty) => DIFFICULTY_TEXT[difficulty]).join(', '),
        memo: call.noteId === null ? null : (bodies.get(call.noteId) ?? null)
      }
    }));
  const written = notes
    .filter((note) => !inCalls.has(note.noteId))
    .map((note) => ({
      at: note.writtenAt,
      contact: {
        key: `note-${note.noteId}`,
        day: dayName(note.writtenAt, today),
        what: CHANNEL_TEXT[note.channel],
        who: callerName(callers, note.writtenByPrincipalId),
        difficulties: null,
        memo: note.body
      }
    }));
  return [...ended, ...written]
    .toSorted((left, right) => compareInstants(right.at, left.at))
    .map(({ contact }) => contact);
}
