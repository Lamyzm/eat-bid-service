/**
 * @module 책임: 패널 맨 위의 공고 머리(학교, 마감까지 남은 시간, 하한율과 기초금액 줄)에 끼울 사실을 eaT 읽기와 Server 응답 둘에서 모으고 화면
 * 표기로 바꾸는 규칙을 소유한다(PDR-0047). 모르는 것은 적지 않는다.
 */
import type { BusinessBidValueV1Response, MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';
import { dayText, durationText, timeText } from '@eatbid/state-words';

import type { EatPageReading } from './eat-page';
import { formatWon } from './value-format';

/** 오른쪽 위 한마디다. `마감까지 18분`에서 `lead`가 `마감까지`, `strong`이 `18분`이다. */
export interface NoticeStatus {
  readonly lead: string | null;
  readonly strong: string;
}

/** 공고 머리 한 장이다. `auctionId`는 사이트 공고 상세로 가는 길에만 쓴다(정체성은 우리 숫자 id, AGENTS 2). */
export interface NoticeFacts {
  /** eaT에서 읽은 공고번호다. 같은 공고를 다시 그리는지만 가른다. */
  readonly bidNo: string;
  readonly auctionId: string | null;
  /** 학교 이름이다. 모르면 공고명, 그것도 모르면 `지금 보는 공고`다. */
  readonly name: string;
  /** 이름이 줄어들었을 때 볼 공고명과 공고번호다. */
  readonly hint: string;
  readonly status: NoticeStatus | null;
  /** 마감 날짜와 시각(`12-31 10:00`)이다. 남은 시간만으로는 어느 날인지 다시 셈해야 해 짚으면 보인다. */
  readonly closes: string | null;
  /** `하한율 90%`다. 지난 낙찰이 없다는 글에도 쓴다. */
  readonly floor: string | null;
  /** `육류`, `하한율 90%`, `기초금액 5,680,000원`이다. */
  readonly details: readonly string[];
}

const UNKNOWN_NOTICE = '지금 보는 공고';

/** 두 응답의 공고 칸이 함께 가진 사실이다. */
interface AuctionFacts {
  readonly auctionId: string;
  readonly organizationLabel: string | null;
  readonly closesAt: string | null;
  readonly floorRate: { readonly value: string } | null;
}

const seoul = (instant: string): Temporal.ZonedDateTime => Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');

/** 마감은 한국 시각으로 날짜까지 쓴다(다른 해면 `2027-01-04 10:00`, ui-words 날짜 표기). */
function closesText(closesAt: string, today: Temporal.PlainDate): string {
  const at = seoul(closesAt);
  const day = at.toPlainDate();
  // 그날을 기준으로 주면 `timeText`가 시각만 낸다. 날짜는 오늘이어도 쓰므로 따로 붙인다.
  return `${dayText(day, today)} ${timeText(at, day)}`;
}

/** 취소된 공고는 큰 판이 그 말을 하므로 비운다. */
function statusOf(record: MyPanelNoticeV1Response | null, closesAt: string | null, now: Temporal.ZonedDateTime): NoticeStatus | null {
  if (record?.state === 'cancelled') return null;
  if (record?.state === 'opened') return { lead: null, strong: '명단 공개' };
  if (record?.state === 'waiting') return { lead: null, strong: '명단 나오기 전' };
  if (closesAt === null) return null;
  const left = now.until(seoul(closesAt), { largestUnit: 'hours' });
  return left.sign > 0 ? { lead: '마감까지', strong: durationText(left) } : { lead: null, strong: '마감' };
}

/** 하한율은 끝 0을 뗀 %다(`90.000` → `90%`, `87.745` 그대로). 글자에서 자르므로 반올림하지 않는다. */
export function floorText(wire: { readonly value: string }): string {
  return `${wire.value.includes('.') ? wire.value.replace(/\.?0+$/u, '') : wire.value}%`;
}

/**
 * eaT 공고 상세를 읽었을 때만 머리를 낸다. 기초금액은 eaT 화면이 가진 값(사장님이 넣을 칸 옆의 그 값)을, 학교·마감·하한율은 Server가 이 공고번호로
 * 찾은 공고에서 가져온다. Server가 아직 답하지 않았거나 그 공고를 못 찾았으면 eaT에서 읽은 것만 채운다 — 다른 공고의 사실을 끼우지 않는다
 * (AGENTS 3). 값 응답은 열린 공고만 찾으므로 마감된 공고의 사실은 패널 공고 기록(`record`)에서 온다.
 */
export function noticeFacts(
  reading: EatPageReading | null,
  response: BusinessBidValueV1Response | null,
  record: MyPanelNoticeV1Response | null,
  now: Temporal.ZonedDateTime,
): NoticeFacts | null {
  const bidNo = reading?.bidNo ?? null;
  if (bidNo === null) return null;
  const valued = response !== null && 'auction' in response ? response.auction : null;
  const found = record !== null && 'auction' in record ? record : null;
  const auction: AuctionFacts | null = valued ?? found?.auction ?? null;
  const title = valued?.title ?? found?.auction.title ?? null;
  const base = reading?.amount?.baseAmount ?? found?.auction.baseAmount.amount ?? null;
  const closesAt = auction?.closesAt ?? null;
  const floor = auction?.floorRate == null ? null : `하한율 ${floorText(auction.floorRate)}`;
  return {
    bidNo,
    auctionId: auction?.auctionId ?? null,
    name: auction?.organizationLabel ?? title ?? UNKNOWN_NOTICE,
    hint: [auction?.organizationLabel, title, valued?.displayBidNo ?? bidNo].filter((part) => part != null).join(', '),
    status: statusOf(record, closesAt, now),
    closes: closesAt === null ? null : closesText(closesAt, now.toPlainDate()),
    floor,
    details: [
      found?.itemLabel ?? null,
      floor,
      record?.state === 'opened' ? `참여 업체 수 ${record.bidderCount}곳` : base === null ? null : `기초금액 ${formatWon(base)}원`,
    ].filter((part) => part !== null),
  };
}
