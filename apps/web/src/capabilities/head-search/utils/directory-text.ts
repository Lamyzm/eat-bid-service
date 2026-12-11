/**
 * @module 책임: 머리 검색 응답(학교·참가제한지역·공고번호)을 팔레트와 검색 화면이 그리는 줄 글로 바꾼다(#321).
 *
 * 날짜는 화면을 연 기기의 시간대가 아니라 KST로 읽는다. eaT 마감과 개찰은 KST이고, 기기 시간대를 따르면 해외에서 연 화면이
 * 하루를 다르게 적는다.
 */
import type {
  DirectoryArea,
  DirectoryAuction,
  DirectoryOpenAuction,
  DirectoryOrganization
} from '@eatbid/contracts/api/v1/directory';
import { Temporal } from '@eatbid/domain';

import { formatCount } from '@/shared/lib/number-format';

const KST = 'Asia/Seoul';
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** "12월 15일 (화)"처럼 KST 달력의 월·일과 요일이다. 넣을 공고 화면의 날짜와 같은 꼴이다. */
export function kstDayText(iso: string): string {
  const time = Temporal.Instant.from(iso).toZonedDateTimeISO(KST);
  return `${time.month}월 ${time.day}일 (${WEEKDAYS[time.dayOfWeek - 1]!})`;
}

/** 하한율 "90.000" → "90%". 소수 끝 0만 걷고 값은 계약이 준 그대로 둔다. */
export function floorRatePercent(value: string): string {
  return `${value.includes('.') ? value.replace(/\.?0+$/, '') : value}%`;
}

/** 공고 정보 줄의 하한율이다(ui-words: 하한율은 공고 정보 줄에만). */
export function floorRateText(value: string): string {
  return `하한율 ${floorRatePercent(value)}`;
}

/** 센 공고의 기준 한 문장이다. 수마다 조건을 붙이지 않고 묶음에 한 번만 적는다(ui-words). */
export function countedFloorText(value: string): string {
  return `낙찰하한율 ${floorRatePercent(value)} 공고 기준이에요`;
}

/** 참가제한지역 이름이다. 관측 라벨이 "경남/김해시" 꼴이라 빗금을 띄어 쓴다. 라벨이 없으면 코드 글자를 그대로 둔다. */
export function areaName(area: DirectoryArea['area']): string {
  return area.label === null ? area.code : area.label.replaceAll('/', ' ');
}

export function organizationName(organization: DirectoryOrganization): string {
  return organization.label;
}

export function openAuctionCountText(organization: DirectoryOrganization): string {
  return `마감 전 공고 ${formatCount(organization.openAuctionCount)}`;
}

export function areaCountText(area: DirectoryArea): string {
  return `지난 12달 공고 ${formatCount(area.auctionCount)}`;
}

export function openAuctionTitle(auction: DirectoryOpenAuction): string {
  return auction.title ?? auction.displayBidNo ?? '제목 없는 공고';
}

export function closesText(auction: DirectoryOpenAuction): string | null {
  return auction.closesAt === null ? null : `${kstDayText(auction.closesAt)} 마감`;
}

/**
 * 공고번호로 찾은 회차의 날짜 글이다. 개찰했으면 개찰일을, 아니면 마감일을 적는다. 번호 끝자리를 차수로 읽지 않는다 — 재공고와
 * 차수는 원본 관계로만 잇는다(AGENTS 4).
 */
export function auctionDayText(auction: DirectoryAuction): string | null {
  if (auction.openedAt !== null) return `${kstDayText(auction.openedAt)} 개찰`;
  if (auction.deadlineAt !== null) return `${kstDayText(auction.deadlineAt)} 마감`;
  return null;
}

/** 검색어가 이름에 든 자리다. 화면은 그 자리를 굵게 칠한다. 대소문자는 가리지 않는다. 없으면 `null`이다. */
export function matchRange(
  text: string,
  query: string
): { readonly start: number; readonly end: number } | null {
  const needle = query.trim().toLowerCase();
  if (needle === '') return null;
  const start = text.toLowerCase().indexOf(needle);
  return start < 0 ? null : { start, end: start + needle.length };
}
