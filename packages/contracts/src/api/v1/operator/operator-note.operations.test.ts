import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorNoteV1Operations } from "./operator-note.operations";
import {
  addOperatorNoteCommandSchema,
  operatorCustomerNoteMatchesSchema,
  operatorCustomerNoteMatchQuerySchema,
  operatorNoteBoardSchema,
  operatorNoteSchema,
} from "./operator-note.resource";

const requestId = "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11";

describe("운영자 연락 기록 공개 계약", () => {
  test("남기기는 연락 방법·글·다시 연락할 날 고르기를 받고 글 앞뒤 공백을 지운다", () => {
    const parsed = addOperatorNoteCommandSchema.parse({ requestId, channel: "phone", body: "  값이 안 뜬다고 하심 ", followUp: { kind: "keep" } });
    expect(parsed.body).toBe("값이 안 뜬다고 하심");
    expect(addOperatorNoteCommandSchema.safeParse({ requestId, channel: "phone", body: "   ", followUp: { kind: "keep" } }).success)
      .toBe(false);
    expect(addOperatorNoteCommandSchema.safeParse({ requestId, channel: "phone", body: "가".repeat(1001), followUp: { kind: "keep" } })
      .success).toBe(false);
    expect(addOperatorNoteCommandSchema.safeParse({ requestId, channel: "email", body: "메일", followUp: { kind: "keep" } }).success)
      .toBe(false);
    expect(addOperatorNoteCommandSchema.parse({ requestId, channel: "memo", body: "메모", followUp: { kind: "set", on: "2026-12-14" } })
      .followUp).toEqual({ kind: "set", on: "2026-12-14" });
    expect(addOperatorNoteCommandSchema.safeParse({ requestId, channel: "memo", body: "메모", followUp: { kind: "set", on: "12-14" } })
      .success).toBe(false);
    expect(addOperatorNoteCommandSchema.safeParse({ requestId: "again", channel: "memo", body: "메모", followUp: { kind: "clear" } })
      .success).toBe(false);
  });

  test("기록 줄은 날을 바꾼 기록에만 다시 연락할 날을 싣고 가린 줄은 글 없이 처리자·시각만 싣는다", () => {
    const note = {
      noteId: "3",
      channel: "message",
      body: "문자 보냄",
      writtenAt: "2026-12-10T05:20:00Z",
      writtenByPrincipalId: "1",
      followUp: { changed: true, nextContactOn: null },
    };
    expect(operatorNoteSchema.parse(note).followUp).toEqual({ changed: true, nextContactOn: null });
    expect(operatorNoteSchema.safeParse({ ...note, followUp: { changed: false, nextContactOn: null } }).success).toBe(false);
    const board = {
      items: [],
      retracted: [{
        noteId: "2",
        channel: "phone",
        writtenAt: "2026-12-09T05:20:00Z",
        writtenByPrincipalId: "1",
        retractedAt: "2026-12-09T06:00:00Z",
        retractedByPrincipalId: "1",
      }],
      nextContactOn: "2026-12-12",
      today: "2026-12-11",
      asOf: "2026-12-11T01:00:00Z",
    };
    expect(operatorNoteBoardSchema.parse(board).retracted).toHaveLength(1);
    expect(operatorNoteBoardSchema.safeParse({ ...board, retracted: [{ ...board.retracted[0], body: "가린 글" }] }).success).toBe(false);
  });

  test("기록 조각은 고객 번호와 걸린 줄의 글·방법·시각만 싣고 검색어는 비울 수 없다", () => {
    const match = {
      workspaceId: "4",
      note: { noteId: "3", channel: "phone", body: "입금자 김철수로 보냄", writtenAt: "2026-12-10T05:20:00Z" },
    };
    expect(operatorCustomerNoteMatchesSchema.parse({ items: [match] }).items).toHaveLength(1);
    expect(operatorCustomerNoteMatchesSchema.safeParse({ items: [{ ...match, note: { ...match.note, writtenByPrincipalId: "1" } }] })
      .success).toBe(false);
    expect(operatorCustomerNoteMatchQuerySchema.safeParse({}).success).toBe(false);
    expect(operatorCustomerNoteMatchQuerySchema.safeParse({ q: "" }).success).toBe(false);
  });

  test("operation 여섯이 공개 registry에 있고 고객·업체 경로와 기록 경로, 고객 목록 조각 경로에 산다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    for (const operation of Object.values(operatorNoteV1Operations)) expect(ids).toContain(operation.operationId);
    expect(operatorNoteV1Operations.listOperatorCustomerNotes.route.segments[0]).toBe("customers");
    expect(operatorNoteV1Operations.addOperatorFirmNote.route.segments[0]).toBe("firms");
    expect(operatorNoteV1Operations.retractOperatorNote.route.segments[0]).toBe("notes");
    expect(operatorNoteV1Operations.listOperatorCustomerNoteMatches.route.segments).toEqual(["customer-note-matches"]);
  });
});
