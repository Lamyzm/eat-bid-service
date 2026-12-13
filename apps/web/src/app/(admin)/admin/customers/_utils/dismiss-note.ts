/**
 * @module 책임: `새 고객에서 빼기` 자리가 단추 대신 남길 글을 정한다 — 이미 뺀 날(받은 답이 앞선다), 그 사이 새 고객이 아니게 됨, 아직 없음.
 */
import { Temporal } from '@eatbid/domain';

import type { DismissNewCustomerResult } from '@/api/operator';

import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';

export type DismissNote =
  | { readonly kind: 'dismissed'; readonly at: string }
  | { readonly kind: 'not-new' };

/**
 * 방금 받은 답이 뺀 시각을 말하면 그것을, 아니면 화면이 읽어 둔 시각을 쓴다 — 화면이 다시 읽기 전에도 누른 결과가 그 자리에 남는다.
 * 남길 글이 없으면(아직 빼지 않음) 없다.
 */
export function dismissNoteOf(
  result: DismissNewCustomerResult | undefined,
  dismissedAt: string | null
): DismissNote | null {
  const answered =
    result?.kind === 'dismissed' && result.response.newCustomer.state === 'dismissed'
      ? result.response.newCustomer.dismissedAt
      : dismissedAt;
  if (answered !== null) return { kind: 'dismissed', at: answered };
  if (result?.kind === 'not-new') return { kind: 'not-new' };
  return null;
}

export function dismissNoteText(note: DismissNote, today: Temporal.PlainDate): string {
  switch (note.kind) {
    case 'dismissed':
      return `확인함 · ${dateText(kstDateOf(Temporal.Instant.from(note.at)), today)}`;
    case 'not-new':
      return '이미 새 고객에서 빠졌어요';
  }
}
