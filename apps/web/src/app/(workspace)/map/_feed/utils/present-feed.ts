/**
 * @module 책임: 내 지역 낙찰 소식 응답을 공고 지도 왼쪽 소식 줄 표시 모델 — 학교·개찰 시각·낙찰 업체·참가제한지역·낙찰 값 — 과 판 머리의
 * 오늘 건수로 옮긴다. 시각은 서버가 준 instant를 KST로 읽고 브라우저 시간대를 쓰지 않는다.
 */
import type { MyAreaAwardRowWire, MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { splitAreaLabel } from '@/entities/area-figure/utils/area-figure';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

export interface FeedRowView {
  readonly key: string;
  readonly organizationId: string;
  readonly school: string;
  /** 오늘 개찰이면 `10:20`, 앞날이면 `12월 18일`이다(같은 화면 기간 글과 같은 꼴). */
  readonly time: string;
  /** 낙찰 업체 실명이다. 같은 값으로 둘 이상이 내 가릴 수 없으면 null이다. */
  readonly winner: string | null;
  readonly area: string;
  readonly value: string;
}

const zoned = (instant: string) => Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');

function timeOf(openedAt: string, today: string): string {
  const time = zoned(openedAt);
  const day = time.toPlainDate().toString();
  if (day !== today) return `${time.month}월 ${time.day}일`;
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

function areaOf(row: MyAreaAwardRowWire): string {
  const [first, ...rest] = row.eligibilityAreas;
  if (first === undefined) return '지역 모름';
  const name = splitAreaLabel(first.label, first.code);
  const short = name.local?.trim() ?? `${name.sido?.trim() ?? ''} 전체`.trim();
  return rest.length === 0 ? short : `${short} 외 ${rest.length}곳`;
}

export function presentFeedRows(response: MyAreaAwardsV1Response): readonly FeedRowView[] {
  const today = response.period.throughDate;
  return response.rows.map((row) => ({
    key: row.auctionId,
    organizationId: row.organization.organizationId,
    school: row.organization.label ?? '학교 이름 모름',
    time: timeOf(row.openedAt, today),
    winner: row.winner?.name ?? null,
    area: areaOf(row),
    value: row.awardedRate === null ? '–' : formatValuePercent(row.awardedRate.value)
  }));
}

/** 판 머리의 `지난 30일 329건`이다. 펼친 줄 수가 아니라 서버 목록 총수다. */
export function feedTotalText(response: MyAreaAwardsV1Response): string {
  return `지난 30일 ${formatCount(response.total)}`;
}
