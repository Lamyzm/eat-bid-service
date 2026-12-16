/**
 * @module 책임: 패널 확인표(지금 eaT에서 보는 공고의 학교·공고명과 기초금액·마감·공고번호·하한율 네 칸)에 끼울 사실을 eaT 읽기와 Server 값
 * 응답에서 모으고 화면 표기로 바꾸는 규칙을 소유한다(#967 B안, #982). 네 칸의 집합은 상태와 상관없이 같고, 모르는 칸은 빈칸(`–`)이다.
 */
import type { BusinessBidValueV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { EatPageReading } from './eat-page';

/**
 * 확인표 한 장이다. 값은 화면에 그대로 쓸 글자이고, 모르면 null이다 — 그리는 쪽이 빈칸(`–`, ui-words 짧게 쓰기 4)으로 둔다.
 * `auctionId`는 사이트 공고 상세로 가는 길에만 쓴다(정체성은 우리 숫자 id, AGENTS 2).
 */
export interface NoticeFacts {
  readonly auctionId: string | null;
  readonly school: string | null;
  readonly title: string | null;
  readonly baseAmount: string | null;
  readonly closes: string | null;
  readonly bidNo: string;
  readonly floorRate: string | null;
}

type AuctionWire = Extract<BusinessBidValueV1Response, { auction: unknown }>['auction'];

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * 마감은 한국 시각으로 날짜까지 쓴다(`12-18 10:00`, 다른 해면 `2027-01-04 10:00`, ui-words 날짜 표기). 오늘이어도 날짜를 둔다 — 시각만
 * 있으면 어느 날 마감인지 다시 셈해야 한다.
 */
function closesText(closesAt: string | null, today: Temporal.PlainDate): string | null {
  if (closesAt === null) return null;
  const at = Temporal.Instant.from(closesAt).toZonedDateTimeISO('Asia/Seoul');
  const day = `${pad(at.month)}-${pad(at.day)}`;
  return `${at.year === today.year ? day : `${at.year}-${day}`} ${pad(at.hour)}:${pad(at.minute)}`;
}

/** 하한율은 끝 0을 뗀 %다(`90.000` → `90%`, `87.745` 그대로). 글자에서 자르므로 반올림하지 않는다. */
function floorText(wire: { readonly value: string } | null): string | null {
  if (wire === null) return null;
  return `${wire.value.includes('.') ? wire.value.replace(/\.?0+$/u, '') : wire.value}%`;
}

/** 원 단위 숫자 글자를 `3,960,000원`으로 쓴다. */
function wonText(digits: string | null): string | null {
  return digits === null ? null : `${digits.replace(/\B(?=(\d{3})+(?!\d))/gu, ',')}원`;
}

/**
 * eaT 공고 상세를 읽었을 때만 확인표를 낸다. 기초금액은 eaT 화면이 가진 값(사장님이 넣을 칸 옆의 그 값)을, 학교·공고명·마감·하한율은 Server가
 * 이 공고번호로 찾은 공고에서 가져온다. Server가 아직 답하지 않았거나 그 공고를 못 찾았으면 eaT에서 읽은 것만 채운다 — 다른 공고의 사실을
 * 끼우지 않는다(AGENTS 3). 공고번호는 Server가 알아본 표기를 먼저 쓴다(넣기가 다시 맞추는 번호와 같게).
 */
export function noticeFacts(
  reading: EatPageReading | null,
  response: BusinessBidValueV1Response | null,
  today: Temporal.PlainDate,
): NoticeFacts | null {
  const bidNo = reading?.bidNo ?? null;
  if (bidNo === null) return null;
  const auction: AuctionWire | null = response !== null && 'auction' in response ? response.auction : null;
  return {
    auctionId: auction?.auctionId ?? null,
    school: auction?.organizationLabel ?? null,
    title: auction?.title ?? null,
    baseAmount: wonText(reading?.amount?.baseAmount ?? null),
    closes: closesText(auction?.closesAt ?? null, today),
    bidNo: auction?.displayBidNo ?? bidNo,
    floorRate: floorText(auction?.floorRate ?? null),
  };
}
