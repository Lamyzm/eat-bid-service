/** @module 책임: 좁은 창의 파란 칸에 적을 수 — 가장 빠른 마감, 고른 사업장이 넣은 수와 어디까지 세었는지 — 를 정한다. */
import type { OpenAuction } from '@/api/auctions';
import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { partOf, type CountedPart } from '@/app/(workspace)/work/_utils/counted-part';
import { isCounted, isEnteredBy, type NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import type { ReadEnd } from '@/app/(workspace)/work/_utils/read-state';

/** 공고는 마감이 빠른 차례로 온다. 보는 사이 마감된 공고는 지나친다. */
export const nextClosing = (notices: readonly OpenAuction[], now: number): OpenAuction | null =>
  notices.find(({ closesAt }) => closesAt !== null && instantMilliseconds(closesAt) > now) ?? null;

export type EnteredTally =
  | { readonly kind: 'pending'; readonly partial: CountedPart | null }
  /** 공고는 있는데 값을 하나도 읽지 못했다. 0건이라고 말할 수 없다. */
  | { readonly kind: 'unknown' }
  | {
      readonly kind: 'ready';
      readonly count: number;
      /** 다 세었으면 null이다. */
      readonly partial: CountedPart | null;
    };

export function enteredTally(
  owns: readonly NoticeOwn[],
  {
    businessId,
    hasMore,
    read
  }: {
    /** 사업장 목록을 아직 모르면 null이다. 그때는 값도 읽지 못한 것이라 셀 공고가 없다. */
    readonly businessId: string | null;
    readonly hasMore: boolean;
    /** 넣은 기록을 읽은 결과다. */
    readonly read: ReadEnd['kind'];
  }
): EnteredTally {
  // 셀 공고가 없으면 넣은 기록을 기다리지 않는다.
  if (owns.length === 0) return { kind: 'ready', count: 0, partial: null };
  // 기록을 못 읽었으면 넣은 표시가 없는 공고도 넣었는지 모른다.
  if (read === 'failed') return { kind: 'unknown' };
  // 다음 쪽이 남은 것은 기록을 읽기 전에도 안다. 먼저 적어 두면 수가 올 때 아래가 밀리지 않는다.
  if (read === 'pending' || owns.some(({ kind }) => kind === 'waiting'))
    return { kind: 'pending', partial: partOf(owns.length, owns.length, hasMore) };
  const counted = owns.filter(isCounted);
  if (counted.length === 0) return { kind: 'unknown' };
  const firm = new Set(businessId === null ? [] : [businessId]);
  return {
    kind: 'ready',
    count: counted.filter((own) => isEnteredBy(own, firm)).length,
    partial: partOf(counted.length, owns.length, hasMore)
  };
}
