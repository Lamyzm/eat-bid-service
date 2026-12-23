/** @module 책임: 오늘 올라온 공고의 글 — 한 줄의 기초금액·지역·품목·개찰일, 목록 제목, 새 공고가 없는 날의 까닭 — 을 정한다. 못 본 값은 지어내지 않는다. */
import type { NoticeItemFilter, RecentNoticesRead } from '@/api/intake';
import { summarizeItemLabel } from '@/entities/item/item-label';

import { kstDayOf, pastDayName } from '@/app/(workspace)/home/_utils/national-days';
import { relativeDay } from '@/app/(workspace)/home/_utils/kst-text';
import { formatCount, formatWon } from '@/shared/lib/number-format';

export type NoticeWire = RecentNoticesRead['recent']['rows'][number];

export function noticeKey({ auctionAttemptId }: NoticeWire): string {
  return auctionAttemptId;
}

export function schoolName({ organization }: NoticeWire): string {
  return organization?.label ?? '기관 이름 모름';
}

export function regionName({ region }: NoticeWire): string {
  return region.sido?.label ?? '지역 모름';
}

/** 기초금액이다. 응답은 원 아래 두 자리를 늘 붙여 보내므로 뗀다. */
export function baseAmountText({ baseAmount }: NoticeWire): string {
  return baseAmount === null
    ? '기초금액 모름'
    : formatWon(baseAmount.amount.split('.')[0] ?? baseAmount.amount);
}

/** `내일 개찰`, `30일 개찰`이다. */
export function openingDayText({ opensAt }: NoticeWire, today: string): string {
  return opensAt === null ? '개찰일 모름' : `${relativeDay(kstDayOf(opensAt), today)} 개찰`;
}

/** 품목이 여럿이면 `농산물 외 1`로 접는다. 품목을 골라 거른 목록에서는 고른 품목이 앞에 선다 — `육류 공고`에 `농산물 외 3`이 서면 잘못 거른 것으로 읽힌다. */
export function itemText({ itemLabel }: NoticeWire, picked: NoticeItemFilter): string {
  if (itemLabel == null) return itemName('unknown');
  const { text, parts } = summarizeItemLabel(itemLabel);
  return picked !== null && parts.length > 1 && parts.some((part) => part === picked)
    ? `${picked} 외 ${parts.length - 1}`
    : text;
}

export function itemName(item: Exclude<NoticeItemFilter, null>): string {
  return item === 'unknown' ? '품목 미표시' : item;
}

/** 목록 제목이다: `최근 공고 894건`, `육류 공고 148건`. 건수는 거름을 모두 통과한 수다. */
export function noticesTitle({ asked, recent }: RecentNoticesRead): string {
  const name = asked.item === null ? '최근' : itemName(asked.item);
  return `${name} 공고 ${formatCount(recent.total)}`;
}

/** 지역 고르기의 선택지다. 오늘 새 공고가 있는 시도만, 서버가 준 차례(많은 곳부터)로 둔다. */
export function sidoOptions({
  bySido
}: RecentNoticesRead): readonly { readonly id: string; readonly name: string }[] {
  return bySido.sidos.map(({ sido }) => ({
    id: sido.codeValueId,
    name: sido.label ?? '지역 모름'
  }));
}

/** 오늘 새 공고가 없을 때의 글이다. 어제도 올라왔으면 오늘만 아직 없는 것이고, 그보다 오래됐으면 언제부터 없는지 말한다. */
export function noNewNoticeText({ recent, meta }: RecentNoticesRead): string {
  const today = kstDayOf(meta.asOf);
  const last = recent.lastNoticeDay === null ? null : pastDayName(recent.lastNoticeDay, today);
  return last === null || last === '어제'
    ? '오늘은 아직 새 공고가 없어요'
    : `${last} 뒤로 새 공고가 없어요`;
}
