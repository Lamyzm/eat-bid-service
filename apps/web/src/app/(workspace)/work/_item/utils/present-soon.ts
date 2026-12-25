/** @module 책임: 펼친 품목 칸의 이른 공고 줄(학교, 품목, 참가 제한, 기초금액, 마감 시각)의 글을 정한다. */
import type { OpenAuction } from '@/api/auctions';

import { momentText } from '@/app/(workspace)/work/_utils/day-text';
import { presentNotice, UNKNOWN } from '@/app/(workspace)/work/_utils/present-notices';

/** 이 조건에 어떤 공고가 있는지 훑어보는 만큼이다. 나머지는 `공고 N건 보기`가 연다. */
const SHOWN = 40;

export interface SoonNotice {
  readonly id: string;
  readonly school: string;
  readonly subject: string;
  readonly areas: string;
  readonly amount: string;
  readonly closes: string;
}

export function soonNotices(notices: readonly OpenAuction[], today: string): readonly SoonNotice[] {
  return notices.slice(0, SHOWN).map((notice) => {
    const { id, school, subject, areas, baseAmount } = presentNotice(notice);
    return {
      id,
      school,
      subject,
      areas: areas === UNKNOWN ? '참가제한지역 모름' : areas,
      amount: baseAmount === UNKNOWN ? '기초금액 모름' : `${baseAmount}원`,
      closes:
        notice.closesAt === null ? '마감 시각 모름' : `${momentText(notice.closesAt, today)} 마감`
    };
  });
}
