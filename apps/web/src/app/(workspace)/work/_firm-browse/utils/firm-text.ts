/**
 * @module 책임: 둘러보기 줄·검색 후보·최근 칩이 업체를 부르는 글(이름·사업자번호·최근 명단의 개찰일과 공고 지역)을 만든다(#251).
 *
 * 업체를 가리키는 것은 늘 `supplierPartyId`지만 화면에는 쓰지 않는다. 같은 이름의 업체를 가르는 것은 검색 후보의 사업자번호이고,
 * 고른 뒤의 줄은 고른 업체가 무엇인지만 말한다.
 */
import type { BidBoardBrowseWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { OperatorFirmCandidate, OperatorRecentFirm, SupplierFirm } from '@/api/operator';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

type Area = BidBoardBrowseWire['eligibilityAreas'][number];

/** 둘러보는 업체 한 줄이다. "청솔푸드 1946 · 김해시 공고 · 둘러보기"로 그린다. */
export interface BrowseLine {
  readonly name: string;
  /** "김해시 공고"처럼 둘러보기가 공고를 고른 eaT 참가제한지역이다. */
  readonly market: string;
}

/** 검색 후보 한 줄이다. */
export interface FirmOption {
  readonly firmId: string;
  readonly name: string;
  /** "123-45-67890"이다. 관측된 번호가 없으면 null이다. */
  readonly businessNumber: string | null;
  /** "2026년 11월 28일 개찰 · 김해시"처럼 가장 최근 명단이다. 명단이 없으면 null이다. */
  readonly latest: string | null;
}

export interface FirmChip {
  readonly firmId: string;
  readonly name: string;
}

export function firmName(firm: SupplierFirm): string {
  if (firm.supplierLabel !== null) return firm.supplierLabel;
  return firm.businessNumber === null ? '이름 미관측' : businessNumberDisplay(firm.businessNumber);
}

/**
 * `경남/김해시`는 `김해시`로, `경남/전체`는 `경남`으로 줄인다. 자르는 규칙은 라벨의 `/` 하나뿐이고 낱말은 바꾸지 않는다. 라벨이
 * 관측되지 않았으면 코드로 부른다.
 */
export function areaText(area: Area): string {
  if (area.label === null) return `지역 코드 ${area.code}`;
  const [sido, rest] = area.label.split('/', 2);
  if (rest === undefined || rest === '') return area.label;
  return rest === '전체' ? sido! : rest;
}

/**
 * 지역 둘까지만 적고 나머지는 수로 접는다. 전국 업체는 제한지역이 열 곳을 넘기도 해서 다 늘어놓으면 줄이 지역 목록이 되고 뒤에
 * 붙는 "둘러보기"가 밀려난다.
 */
export function areaList(areas: readonly Area[]): string {
  const named = areas.map(areaText);
  if (named.length <= 2) return named.join(', ');
  return `${named.slice(0, 2).join(', ')} 외 ${named.length - 2}곳`;
}

export function presentBrowseLine(browse: BidBoardBrowseWire): BrowseLine {
  const areas = browse.eligibilityAreas;
  return {
    name: firmName(browse.firm),
    market: areas.length === 0 ? '넣은 공고 없음' : `${areaList(areas)} 공고`
  };
}

/** 개찰일은 기기 시간대가 아니라 KST 달력으로 읽는다. eaT 개찰이 KST라 해외에서 연 화면이 날짜를 다르게 읽지 않게 한다. */
function openedText(lastOpenedAt: string): string {
  const date = Temporal.Instant.from(lastOpenedAt).toZonedDateTimeISO('Asia/Seoul');
  return `${date.year}년 ${date.month}월 ${date.day}일 개찰`;
}

export function presentFirmOption(candidate: OperatorFirmCandidate): FirmOption {
  const areas = candidate.latestEligibilityAreas;
  return {
    firmId: candidate.supplierPartyId,
    name: firmName(candidate),
    businessNumber:
      candidate.businessNumber === null ? null : businessNumberDisplay(candidate.businessNumber),
    latest:
      candidate.lastOpenedAt === null
        ? null
        : [
            openedText(candidate.lastOpenedAt),
            ...(areas === null || areas.length === 0 ? [] : [areaList(areas)])
          ].join(' · ')
  };
}

export function presentFirmChip(firm: OperatorRecentFirm): FirmChip {
  return { firmId: firm.supplierPartyId, name: firmName(firm) };
}
