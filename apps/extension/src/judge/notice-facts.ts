/**
 * @module 책임: 패널 확인표(지금 eaT에서 보는 공고의 학교·공고명과 기초금액·마감·공고번호·하한율·참여 업체 수 줄)에 끼울 사실을 eaT 읽기와
 * Server 응답 둘에서 모으고 화면 표기로 바꾸는 규칙을 소유한다(#982, #1390). 모르는 줄은 null이고 그리는 쪽이 줄을 뺀다.
 */
import type { BusinessBidValueV1Response, MyPanelNoticeV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';
import { dayText, timeLeftText, timeText } from '@eatbid/state-words';

import type { EatPageReading } from './eat-page';
import { biddersText } from './notice-outcome';
import { formatWon } from './value-format';

/**
 * 확인표 한 장이다. 값은 화면에 그대로 쓸 글자이고, 모르면 null이다 — 그리는 쪽이 그 줄을 뺀다.
 * `auctionId`는 사이트 공고 상세로 가는 길에만 쓴다(정체성은 우리 숫자 id, AGENTS 2).
 */
export interface NoticeFacts {
  readonly auctionId: string | null;
  readonly school: string | null;
  readonly title: string | null;
  readonly baseAmount: string | null;
  /** 마감 전이면 남은 시간까지 붙는다(`12-28 10:00, 3일 0시간 남음`). 개찰 결과가 나온 공고에는 두지 않는다. */
  readonly closes: string | null;
  readonly bidNo: string;
  readonly floorRate: string | null;
  /** 개찰 결과가 나온 공고에만 있다(`27곳, 하한미달 4곳`). */
  readonly bidders: string | null;
}

/** 두 응답의 공고 칸이 함께 가진 사실이다. */
interface AuctionFacts {
  readonly auctionId: string;
  readonly organizationLabel: string | null;
  readonly closesAt: string | null;
  readonly floorRate: { readonly value: string } | null;
}

/**
 * 마감은 한국 시각으로 날짜까지 쓴다(`12-18 10:00`, 다른 해면 `2027-01-04 10:00`, ui-words 날짜 표기). 오늘이어도 날짜를 둔다 — 시각만
 * 있으면 어느 날 마감인지 다시 셈해야 한다. 마감 전이면 남은 시간을 붙이고, 지난 마감에는 붙이지 않는다.
 */
function closesText(closesAt: string | null, now: Temporal.ZonedDateTime): string | null {
  if (closesAt === null) return null;
  const at = Temporal.Instant.from(closesAt).toZonedDateTimeISO('Asia/Seoul');
  const day = at.toPlainDate();
  // 그날을 기준으로 주면 `timeText`가 시각만 낸다. 날짜는 오늘이어도 쓰므로 따로 붙인다.
  const written = `${dayText(day, now.toPlainDate())} ${timeText(at, day)}`;
  const left = now.until(at, { largestUnit: 'hours' });
  return left.sign > 0 ? `${written}, ${timeLeftText(left)}` : written;
}

/** 하한율은 끝 0을 뗀 %다(`90.000` → `90%`, `87.745` 그대로). 글자에서 자르므로 반올림하지 않는다. */
function floorText(wire: { readonly value: string } | null): string | null {
  if (wire === null) return null;
  return `${wire.value.includes('.') ? wire.value.replace(/\.?0+$/u, '') : wire.value}%`;
}

/** 원 단위 숫자 글자를 `3,960,000원`으로 쓴다. */
function wonText(digits: string | null): string | null {
  return digits === null ? null : `${formatWon(digits)}원`;
}

/**
 * eaT 공고 상세를 읽었을 때만 확인표를 낸다. 기초금액은 eaT 화면이 가진 값(사장님이 넣을 칸 옆의 그 값)을, 학교·공고명·마감·하한율은 Server가
 * 이 공고번호로 찾은 공고에서 가져온다. Server가 아직 답하지 않았거나 그 공고를 못 찾았으면 eaT에서 읽은 것만 채운다 — 다른 공고의 사실을
 * 끼우지 않는다(AGENTS 3). 공고번호는 Server가 알아본 표기를 먼저 쓴다(넣기가 다시 맞추는 번호와 같게). 값 응답은 열린 공고만 찾으므로 마감된
 * 공고의 사실은 패널 공고 기록(`record`)에서 온다.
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
  const recorded = record !== null && 'auction' in record ? record.auction : null;
  const auction: AuctionFacts | null = valued ?? recorded;
  const opened = record?.state === 'opened' ? record : null;
  return {
    auctionId: auction?.auctionId ?? null,
    school: auction?.organizationLabel ?? null,
    title: valued?.title ?? recorded?.title ?? null,
    baseAmount: wonText(reading?.amount?.baseAmount ?? recorded?.baseAmount.amount ?? null),
    closes: opened === null ? closesText(auction?.closesAt ?? null, now) : null,
    bidNo: valued?.displayBidNo ?? bidNo,
    floorRate: floorText(auction?.floorRate ?? null),
    bidders: opened === null ? null : biddersText(opened),
  };
}
