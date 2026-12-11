/**
 * @module 책임: 고객 목록 줄이 연락 기록 글로만 걸렸을 때 붙이는 한 줄 — `연락 기록 12-03 · …김철수 이름으로…` — 을 만든다(admin-ia spec §1.1).
 * 위 머리 검색(#712)도 같은 꼴을 쓰도록 기록 한 줄과 검색어만 받는다.
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorCustomerNoteMatch } from '@/api/operator';

import { kstDateOfText } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';

// 걸린 말 앞에 남기는 글자 수와 조각 전체 글자 수다. 표 한 칸에서 한 줄로 끝나는 길이다.
const BEFORE = 8;
const LENGTH = 28;

/**
 * 걸린 말이 보이게 글을 자른다. 줄바꿈과 겹친 공백은 한 칸으로 편다. 서버는 대소문자를 가리지 않고 찾았으므로 여기서도 같게 찾고, 못 찾으면
 * (공백을 편 탓) 글 앞에서 자른다. 잘린 쪽에 `…`를 붙인다.
 */
export function noteSnippet(body: string, q: string): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  const needle = q.trim().toLowerCase();
  const at = needle === '' ? -1 : flat.toLowerCase().indexOf(needle);
  const start = at < 0 ? 0 : Math.max(0, at - BEFORE);
  const end = Math.min(flat.length, Math.max(start + LENGTH, at + needle.length));
  // 자른 자리가 공백이면 `… 달부터`처럼 말줄임과 글 사이가 벌어진다. 잘린 조각의 앞뒤 공백을 걷는다.
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

export function noteMatchText(
  note: OperatorCustomerNoteMatch['note'],
  q: string,
  today: Temporal.PlainDate
): string {
  return `연락 기록 ${dateText(kstDateOfText(note.writtenAt), today)} · ${noteSnippet(note.body, q)}`;
}
