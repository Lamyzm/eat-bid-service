/**
 * @module 책임: 공고·개찰 결과·열린 공고 줄에서 공고 상세 머리의 글(기초금액·남은 시간·사실 칸·학교 위치)을 서버에서 한 번 만든다. 시각 셈은
 * Temporal로 여기서 끝내고 브라우저에는 글만 넘긴다.
 */
import type { AuctionV1Response, OpenAuction } from '@eatbid/contracts/api/v1/auctions';
import { Temporal } from '@eatbid/domain';

import { buildSchoolRoute } from '@/routing/school';
import { NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';
import {
  formatCount,
  formatTimeLeft,
  formatValuePercent,
  isTimeLeftSoon
} from '@/shared/lib/number-format';

import { floorRateText, schoolNameOf } from '../_past/utils/present-past';
import type { RosterView } from '../_post/utils/post-view';
import { moneyText } from './base-rate';
import type { HeadingView } from './heading-view';
import { kstMonthDayClock } from './kst-time';

function locationOf(auction: AuctionV1Response, open: OpenAuction | null): HeadingView['location'] {
  const region = open?.region ?? auction.location;
  const parts = [region?.sido?.label ?? null, region?.sigungu?.label ?? null].filter(
    (part): part is string => part !== null
  );
  if (parts.length === 0) return null;
  const text = parts.join(' ');
  return {
    text,
    // 기관 주소를 아직 받지 않아(#932 빈 곳) 시군구와 학교 이름으로 지도를 찾는다.
    mapHref: `${NAVER_MAP_SEARCH_BASE}${encodeURIComponent(`${text} ${schoolNameOf(auction)}`)}`
  };
}

function common(auction: AuctionV1Response, open: OpenAuction | null) {
  return {
    name: schoolNameOf(auction),
    schoolHref:
      auction.organization === null
        ? null
        : buildSchoolRoute({ organizationId: auction.organization.organizationId }),
    baseText: moneyText(auction.pricing.baseAmount.amount),
    location: locationOf(auction, open)
  };
}

function bidNumber(auction: AuctionV1Response): HeadingView['notes'] {
  const number = auction.identity.displayBidNumber;
  return number === null ? [] : [{ text: number, tone: 'quiet' }];
}

export function presentPreHeading(input: {
  readonly auction: AuctionV1Response;
  readonly open: OpenAuction | null;
  readonly now: string;
}): HeadingView {
  const { auction } = input;
  const deadline = auction.schedule.deadlineAt;
  const left =
    deadline === null
      ? null
      : Temporal.Instant.from(input.now).until(Temporal.Instant.from(deadline));
  const floor = auction.terms?.floorRate?.value ?? null;
  return {
    ...common(auction, input.open),
    notes: [
      ...(left === null || left.sign <= 0
        ? []
        : [
            {
              text: formatTimeLeft(left),
              tone: isTimeLeftSoon(left) ? ('soon' as const) : ('plain' as const)
            }
          ]),
      ...bidNumber(auction)
    ],
    facts: [
      ...(floor === null ? [] : [{ term: '하한율', detail: floorRateText(floor) }]),
      {
        term: '품목',
        detail: input.open?.itemLabel ?? auction.classification?.itemLabel ?? '모름'
      },
      ...(deadline === null ? [] : [{ term: '마감', detail: kstMonthDayClock(deadline) }])
    ]
  };
}

/** 개찰 뒤 오른쪽 사실 칸에 늘 서는 항목이다. 명단 대기·유찰에도 같은 칸을 세워 명단이 들어와도 머리가 흔들리지 않는다(core9 시안). */
const POST_TERMS = ['개찰', '낙찰 업체', '낙찰 값', '하한선', '하한미달', '참여'] as const;
const DASH = '–';

export function presentPostHeading(input: {
  readonly auction: AuctionV1Response;
  readonly openedAt: string | null;
  /** 명단 대기·명단·유찰이다. 명단 대기면 값 자리를 비워 두고, 유찰이면 낙찰 업체 칸에 `유찰`을 둔다. */
  readonly state: 'roster-waiting' | 'roster' | 'failed';
  readonly winnerName: string | null;
  readonly winning: string | null;
  readonly floor: string | null;
  readonly roster: RosterView | null;
}): HeadingView {
  const { auction, roster } = input;
  const waiting = input.state === 'roster-waiting';
  const known: Record<(typeof POST_TERMS)[number], string | null> = {
    개찰: input.openedAt === null ? DASH : kstMonthDayClock(input.openedAt),
    '낙찰 업체': input.state === 'failed' ? '유찰' : input.winnerName,
    '낙찰 값': input.winning === null ? null : formatValuePercent(input.winning),
    하한선: input.floor === null ? null : formatValuePercent(input.floor),
    하한미달: roster === null ? null : formatCount(roster.below.length, '곳'),
    참여:
      roster === null
        ? null
        : `${formatCount(roster.above.length + roster.below.length, '곳')} · 하한 위 ${formatCount(roster.above.length, '곳')}`
  };
  return {
    ...common(auction, null),
    notes: [
      ...(waiting ? [{ text: '명단 나오기 전', tone: 'badge' as const }] : []),
      ...bidNumber(auction)
    ],
    facts: POST_TERMS.map((term) => ({
      term,
      // 명단 대기는 아직 모르는 값이라 자리만 잡는다. 그 밖에 모르는 값은 모른다고 `–`로 둔다.
      detail: known[term] ?? (waiting ? null : DASH)
    }))
  };
}
