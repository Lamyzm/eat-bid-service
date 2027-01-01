/**
 * @module 책임: 이 학교 공고 가운데 펼친 칸의 표에 세울 것을 고른다. 기준 사업장이 넣은 공고가 있으면 넣은 값과 `eatbid 추천`을, 없으면 전국 값과 실제 낙찰을 견준다. 표의 제목과
 * 설명도 여기서 정한다.
 */
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withJosa } from '@/shared/lib/josa';
import { formatCount } from '@/shared/lib/number-format';

import { nationalRows, type NationalRow } from './national-rows';
import { countReplay, type ReplayCount } from './replay-count';
import { replayedRounds } from './replay-rows';

export type SchoolNotices =
  | {
      readonly kind: 'entered';
      readonly rounds: readonly Round[];
      readonly values: EatbidValues;
      readonly count: ReplayCount;
    }
  /** 오래된 공고부터다. 지난 낙찰이 없으면 비어 있다. */
  | { readonly kind: 'national'; readonly rows: readonly NationalRow[] };

export function schoolNotices(
  rounds: readonly Round[],
  values: EatbidValues,
  standing: OwnBusiness
): SchoolNotices {
  const entered = replayedRounds(rounds, values);
  return entered.length === 0
    ? { kind: 'national', rows: nationalRows(rounds, values) }
    : { kind: 'entered', rounds: entered, values, count: countReplay(entered, values, standing) };
}

/** 표에 서는 줄 수다. */
export function schoolCount(notices: SchoolNotices): number {
  return notices.kind === 'entered' ? notices.rounds.length : notices.rows.length;
}

/** @param notices 읽는 중이면 null이다. @param item 품목을 모르면 null이다. */
export function schoolTitle(notices: SchoolNotices | null, item: string | null): string {
  const subject = item === null ? '공고' : `${item} 공고`;
  if (notices === null) return `이 학교 ${subject}`;
  const count = schoolCount(notices);
  if (notices.kind === 'entered') return `이 학교에 넣은 ${subject} ${formatCount(count)}`;
  return count === 0 ? `이 학교 ${subject}` : `이 학교 ${subject} ${formatCount(count)}`;
}

/**
 * 이 학교의 회차는 두 해를 읽는다. 왼쪽의 1년과 섞어 읽지 않게 기간을 먼저 말한다.
 * @param isCurrent 읽은 두 해가 오늘까지 이어지는지다. 오래된 공고는 그 공고의 앞뒤 두 해라 `최근`이 아니다.
 */
export function schoolNote(notices: SchoolNotices, name: string, isCurrent: boolean): string {
  const span = isCurrent ? '최근 2년 동안' : '이 공고 무렵 2년 동안';
  return notices.kind === 'entered'
    ? `${span} 내 낙찰 ${formatCount(notices.count.mine)}, eatbid 값이었다면 ${formatCount(notices.count.picked)}. 색칠한 칸이 낙찰 자리예요`
    : `${span} ${withJosa(name, '이/가')} 넣은 공고가 없어 전국 값과 실제 낙찰을 비교해요`;
}
