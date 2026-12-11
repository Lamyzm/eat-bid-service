/**
 * @module 책임: 고객 목록 줄이 연락 기록 글로만 걸렸을 때 붙이는 한 줄 — `연락 기록 12-03 · …김철수 이름으로…` — 의 조각을 만든다(admin-ia spec §1.1).
 * 위 머리 검색(#712)도 같은 꼴을 쓰도록 기록 한 줄과 검색어만 받고, 걸린 말을 따로 돌려줘 그리는 쪽이 강조한다.
 */
import type { Temporal } from '@eatbid/domain';

import type { OperatorCustomerNoteMatch } from '@/api/operator';

import { kstDateOfText } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';

// 걸린 말 앞에 남기는 글자 수와 조각 전체 글자 수다. 1366 폭에서 고객 칸을 넓혀 옆 칸을 밀어내지 않는 길이다.
const BEFORE = 6;
const LENGTH = 18;
// 자른 자리를 낱말 경계(띄어쓰기)로 옮길 때 더 가져올 수 있는 글자 수다. `…달부터`처럼 낱말 머리가 잘리지 않게 한다.
const WORD_SLACK = 6;

/** 걸린 말 앞·걸린 말·뒤다. 말줄임은 앞·뒤에 이미 붙어 있다. 걸린 말을 글에서 못 찾았으면 `hit`이 비고 글은 `before`에 있다. */
export interface NoteSnippet {
  readonly before: string;
  readonly hit: string;
  readonly after: string;
}

/**
 * 걸린 말이 보이게 글을 자른다. 줄바꿈과 겹친 공백은 한 칸으로 편다. 서버는 대소문자를 가리지 않고 찾았으므로 여기서도 같게 찾고, 못 찾으면
 * (공백을 편 탓) 글 앞에서 자른다. 자른 자리는 가까운 띄어쓰기로 옮기고 잘린 쪽에 `…`를 붙인다.
 */
export function noteSnippet(body: string, q: string): NoteSnippet {
  const flat = body.replace(/\s+/g, ' ').trim();
  // 검색어도 글과 같이 공백을 편다. 서버는 원문에서 찾았으므로 겹친 공백이 든 검색어도 여기서 찾게 한다.
  const needle = q.trim().replace(/\s+/g, ' ').toLowerCase();
  const at = needle === '' ? -1 : flat.toLowerCase().indexOf(needle);
  const rawStart = at < 0 ? 0 : Math.max(0, at - BEFORE);
  const rawEnd = Math.min(flat.length, Math.max(rawStart + LENGTH, at + needle.length));
  const space = flat.lastIndexOf(' ', rawStart);
  const start = rawStart > 0 && space >= 0 && rawStart - space <= WORD_SLACK ? space + 1 : rawStart;
  const next = flat.indexOf(' ', rawEnd);
  const end = rawEnd < flat.length && next >= 0 && next - rawEnd <= WORD_SLACK ? next : rawEnd;
  const lead = start > 0 ? '…' : '';
  const tail = end < flat.length ? '…' : '';
  if (at < 0)
    return { before: `${lead}${flat.slice(start, end).trim()}${tail}`, hit: '', after: '' };
  return {
    before: `${lead}${flat.slice(start, at).trimStart()}`,
    hit: flat.slice(at, at + needle.length),
    after: `${flat.slice(at + needle.length, end).trimEnd()}${tail}`
  };
}

/** 조각 앞에 붙는 머리다(`연락 기록 12-03 · `). 날짜는 기록을 남긴 한국 날짜다. */
export function noteMatchHead(
  note: OperatorCustomerNoteMatch['note'],
  today: Temporal.PlainDate
): string {
  return `연락 기록 ${dateText(kstDateOfText(note.writtenAt), today)} · `;
}
