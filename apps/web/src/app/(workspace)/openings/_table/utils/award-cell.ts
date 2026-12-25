/** @module 책임: 표의 `낙찰` 칸에 쓸 글을 정한다. 낙찰을 모르는 공고와, 낙찰은 났지만 기초금액 대비로 옮길 수 없는 공고를 가른다. */
import type { OpeningNotice } from '@/app/(workspace)/openings/_utils/opening-notice';

export interface ValueText {
  /** 낙찰률이거나, 낙찰을 모를 때의 말이다. 낙찰은 났는데 비율만 모르면 비운다. */
  readonly value: string | null;
  readonly known: boolean;
  readonly firm: string | null;
}

export function awardCell(award: OpeningNotice['award']): ValueText {
  if (award === null) return { value: '결과 모름', known: false, firm: null };
  return { value: award.rate?.text ?? null, known: true, firm: award.name };
}
