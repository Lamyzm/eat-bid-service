/** @module 책임: 연락 기록 판의 화면 글 — 연락 방법 이름, 기록 줄의 머리 글, 숨긴 줄 글, 숨기기 단추의 접근 이름 — 을 만든다(admin-ia spec §1.3). */
import { Temporal } from '@eatbid/domain';

import type { OperatorNote, OperatorNoteChannel, OperatorRetractedNote } from '@/api/operator';

import { dateText, momentText } from '@/app/(admin)/admin/customers/_utils/present-customer';

export const CHANNEL_TEXT: Readonly<Record<OperatorNoteChannel, string>> = {
  phone: '전화',
  message: '문자·카톡',
  memo: '메모'
};

/** `12-10 14:20 · 전화 · 다시 연락 12-12 · 운영자`. 날을 바꾸지 않은 기록은 날을 붙이지 않는다. */
export function noteHeadText(note: OperatorNote, today: Temporal.PlainDate): string {
  const parts = [momentText(note.writtenAt, today), CHANNEL_TEXT[note.channel]];
  if (note.followUp.changed) {
    parts.push(
      note.followUp.nextContactOn === null
        ? '다시 연락 정하지 않음'
        : `다시 연락 ${dateText(Temporal.PlainDate.from(note.followUp.nextContactOn), today)}`
    );
  }
  parts.push('운영자');
  return parts.join(' · ');
}

/** `12-10 14:20 · 전화 · 12-11 09:00에 숨김`. 숨기기는 글만 감추므로 남긴 때와 숨긴 때만 보인다. */
export function retractedText(note: OperatorRetractedNote, today: Temporal.PlainDate): string {
  return `${momentText(note.writtenAt, today)} · ${CHANNEL_TEXT[note.channel]} · ${momentText(note.retractedAt, today)}에 숨김 · 운영자`;
}

/** 줄마다 같은 단추가 되풀이되므로 접근 이름에 그 줄의 시각과 연락 방법을 붙인다. */
export function noteLabel(note: OperatorNote, today: Temporal.PlainDate): string {
  return `${momentText(note.writtenAt, today)} ${CHANNEL_TEXT[note.channel]} 기록`;
}

/**
 * 오른쪽 칸의 `마지막 연락`이다. 숨기지 않은 `전화`·`문자·카톡` 줄 가운데 가장 최근 것이고(spec §3 — 가장 큰 기록 번호), 없으면 null이다.
 * 메모는 고객과 말한 일이 아니므로 세지 않는다. 메모를 세면 어제 통화한 고객과 메모만 남긴 고객이 이 칸에서 갈리지 않는다(README §5.1).
 * 숨긴 줄은 판이 따로 주므로 여기 오지 않는다.
 */
export function lastContactText(
  items: readonly OperatorNote[],
  today: Temporal.PlainDate
): string | null {
  const last = items.find((note) => note.channel !== 'memo');
  if (last === undefined) return null;
  const day = Temporal.Instant.from(last.writtenAt).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  return `${dateText(day, today)} · ${CHANNEL_TEXT[last.channel]}`;
}
