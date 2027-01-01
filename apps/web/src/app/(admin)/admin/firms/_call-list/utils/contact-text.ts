/**
 * @module 책임: 업체와의 마지막 연락과 다시 연락할 날 가운데 지금 볼 것 하나를 고른다. 오늘 해야 할 연락이 지난 연락보다 먼저다(#1689).
 */
import type { OperatorCallFirm, OperatorCallResult } from '@/api/operator-calls';
import { dateText, kstDayOf } from '@/shared/lib/kst-text';

export const CALL_RESULT_TEXT: Readonly<Record<OperatorCallResult, string>> = {
  'record-sent': '기록 보냄',
  later: '나중에 다시',
  'not-interested': '관심 없음',
  'no-answer': '안 받음',
  'wrong-number': '번호 틀림',
  refused: '전화 거절'
};
const NOTE_TEXT = { phone: '전화', message: '문자·카톡' } as const;

export interface ContactText {
  /** `due`는 오늘이거나 지난 약속이다. 목록에서 굵게 보인다. */
  readonly tone: 'due' | 'plain' | 'none';
  readonly text: string;
}

export function nextContactText(next: string, today: string): string {
  if (next < today) return '다시 연락할 날이 지났어요';
  return next === today ? '오늘 다시 연락' : `${dateText(next)} 다시 연락`;
}

type Contact = Pick<OperatorCallFirm, 'declined' | 'nextContactOn' | 'lastContact'>;

/** 날짜는 모두 KST의 `YYYY-MM-DD`라 글자로 견주어도 차례가 맞는다. */
export function contactText(firm: Contact, today: string): ContactText {
  const { nextContactOn: next, lastContact: last } = firm;
  if (firm.declined) return { tone: 'plain', text: '전화하지 않을 업체' };
  if (next !== null) {
    return { tone: next <= today ? 'due' : 'plain', text: nextContactText(next, today) };
  }
  if (last === null) return { tone: 'none', text: '연락 전' };
  const how = last.kind === 'call' ? CALL_RESULT_TEXT[last.result] : NOTE_TEXT[last.channel];
  return { tone: 'plain', text: `${dateText(kstDayOf(last.at))} ${how}` };
}
