/** @module 책임: 현황판이 보일 소식의 갈래(모두·새 공고·결과)와 그 이름, 갈래마다 셀 건수를 정한다. 단추·지도·타일·묶음이 같은 셈을 쓴다. */
import type { IntakeRegionCounts } from '@/api/intake';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { formatCount } from '@/shared/lib/number-format';

export const NEWS_KINDS = ['all', 'notices', 'results'] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export const NEWS_NAME: Readonly<Record<NewsKind, string>> = {
  all: '모두',
  notices: '새 공고',
  results: '결과'
};

export function newsCount(
  { notices, results }: Pick<IntakeRegionCounts, 'notices' | 'results'>,
  kind: NewsKind
): number {
  switch (kind) {
    case 'all':
      return notices + results;
    case 'notices':
      return notices;
    case 'results':
      return results;
  }
}

/** 0건이라고 말할 수 없는 수인가다. 수집이 늦은 갈래의 0건은 없다는 뜻이 아니라 아직 읽지 못했다는 뜻이다. */
export function isUnread(count: number, kind: NewsKind, late: readonly IntakeLane[]): boolean {
  return count === 0 && (kind === 'all' ? late.length > 0 : late.includes(kind));
}

/** 읽어 줄 건수다. */
export function newsCountText(count: number, kind: NewsKind, late: readonly IntakeLane[]): string {
  return isUnread(count, kind, late) ? '건수 모름' : formatCount(count);
}

/** 빈 목록의 글이다. 수집이 늦은 날에도 맞는 말이 되게, 소식이 없다고 하지 않고 들어온 것이 없다고 한다. */
export const EMPTY_NEWS: Readonly<Record<NewsKind, string>> = {
  all: '들어온 새 공고와 결과가 아직 없어요',
  notices: '들어온 새 공고가 아직 없어요',
  results: '들어온 결과가 아직 없어요'
};
