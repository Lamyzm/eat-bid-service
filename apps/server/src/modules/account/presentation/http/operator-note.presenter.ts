/** @module 책임: 운영자 연락 기록 판을 v1 공개 응답 표현으로 옮긴다 — bigint·시각·KST 날짜를 손실 없는 텍스트로 바꾼다(#695). */
import type { OperatorCustomerNoteMatchesV1Response, OperatorNoteBoardV1Response } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { OperatorCustomerNoteMatchRow } from "../../application/operator-customer-reader";
import type { OperatorNoteBoardView } from "../../application/operator-notes";

function dateText(value: Temporal.PlainDate | null): string | null {
  return value === null ? null : value.toString();
}

export function toOperatorNoteBoardResponse(view: OperatorNoteBoardView): OperatorNoteBoardV1Response {
  return {
    items: view.items.map((note) => ({
      noteId: bigintText(note.noteId),
      channel: note.channel,
      body: note.body,
      writtenAt: instantText(note.writtenAt),
      writtenByPrincipalId: bigintText(note.writtenByPrincipalId),
      followUp: note.followUp.changed ? { changed: true, nextContactOn: dateText(note.followUp.nextContactOn) } : { changed: false },
    })),
    retracted: view.retracted.map((note) => ({
      noteId: bigintText(note.noteId),
      channel: note.channel,
      writtenAt: instantText(note.writtenAt),
      writtenByPrincipalId: bigintText(note.writtenByPrincipalId),
      retractedAt: instantText(note.retractedAt),
      retractedByPrincipalId: bigintText(note.retractedByPrincipalId),
    })),
    nextContactOn: dateText(view.nextContactOn),
    today: view.today.toString(),
    asOf: instantText(view.asOf),
  };
}

export function toOperatorCustomerNoteMatchesResponse(
  matches: readonly OperatorCustomerNoteMatchRow[],
): OperatorCustomerNoteMatchesV1Response {
  return {
    items: matches.map((match) => ({
      workspaceId: bigintText(match.workspaceId),
      note: { noteId: bigintText(match.noteId), channel: match.channel, body: match.body, writtenAt: instantText(match.writtenAt) },
    })),
  };
}
