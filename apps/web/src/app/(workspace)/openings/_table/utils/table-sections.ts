/** @module 책임: 하루의 공고를 표의 묶음으로 나눈다. 그림과 같은 차례로 두고, 그림에 없는 공고는 맨 아래에 종류별로 묶는다. */
import type { DayItem, DayView, HiddenItem } from '@/app/(workspace)/openings/_utils/day-view';
import { HIDDEN_TITLES } from '@/app/(workspace)/openings/_utils/hidden-words';
import { formatCount } from '@/shared/lib/number-format';

export type TableLine = DayItem | HiddenItem;

export interface TableSection {
  readonly key: string;
  /** 업체 적은 순은 나누지 않아 제목이 없다. */
  readonly title: string | null;
  /** 그림에 없는 공고의 묶음이다. */
  readonly hidden: boolean;
  readonly lines: readonly TableLine[];
}

export function tableSections({ groups, hidden }: DayView): readonly TableSection[] {
  return [
    ...groups.map(({ group, items }) => ({
      key: `${group ?? 'all'}`,
      title: group === null ? null : `하한율 ${group}% 공고 ${formatCount(items.length)}`,
      hidden: false,
      lines: items
    })),
    ...hidden.map(({ kind, items }) => ({
      key: kind,
      title: `${HIDDEN_TITLES[kind]} ${formatCount(items.length)}`,
      hidden: true,
      lines: items
    }))
  ];
}

export const lineCount = (sections: readonly TableSection[]): number =>
  sections.reduce((sum, { lines }) => sum + lines.length, 0);

/** 그 공고가 표의 몇째 줄인가다(1부터). 없으면 0이다. */
export const lineOf = (sections: readonly TableSection[], auctionId: string | null): number =>
  sections.flatMap(({ lines }) => lines).findIndex(({ notice }) => notice.auctionId === auctionId) +
  1;

/** 앞에서부터 그만큼의 공고만 남긴다. 제목의 건수는 묶음 전체의 수 그대로다. */
export function firstLines(
  sections: readonly TableSection[],
  limit: number
): readonly TableSection[] {
  let left = limit;
  return sections.flatMap((section) => {
    if (left <= 0) return [];
    const lines = section.lines.slice(0, left);
    left -= lines.length;
    return [{ ...section, lines }];
  });
}
