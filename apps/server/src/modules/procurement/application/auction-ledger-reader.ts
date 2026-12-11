/**
 * @module 책임: 공고 장부가 읽는 사실(활성 회차 요약 위 개찰 회차의 하한·하한 위 최저·업체별 최저 투찰, 계정의 이용권 기간)의 port와
 * record를 소유한다.
 *
 * 사업장별과 기관별은 회차를 고르는 길만 다르고 한 회차 × 한 업체의 사실은 같은 SQL 조각이 센다. 둘이 따로 세면 같은 공고가 두
 * 화면에서 다른 값이 된다 — 이 port가 생긴 까닭이다(#307).
 */
import type { BidRate, Money, ObservedBidRate, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { LearnedFirmDesignationPeriod } from "../domain/learned-firm-history";
import type { CodeReferenceRecord } from "./auction-reader";

/** 회차 하나 × 업체 하나의 개찰 사실이다. 판정 재료만 싣고 판정은 하지 않는다. */
export interface AuctionLedgerFactRecord {
  readonly auctionAttemptId: bigint;
  readonly supplierPartyId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
  readonly baseAmount: Money;
  /** 예정가격이다. 관측되지 않았거나 eaT가 추첨 전·유찰 회차에 보내는 0이면 null이다. */
  readonly plannedAmount: Money | null;
  readonly floorRate: BidRate | null;
  /**
   * 요약 revision이 명단 블록을 관측했는가. 관측하지 못한 회차의 줄 수 0은 "아무도 안 넣음"이 아니라 "모름"이라, 유찰로 세지 않는다.
   */
  readonly rosterObserved: boolean;
  /** 명단 줄 수다. */
  readonly bidderCount: number;
  /**
   * 하한 이상 투찰 중 가장 낮은 투찰률(예정가격 대비 %)이다. 하한율을 모르거나 하한 이상 투찰이 없으면 null이다. 금액 열이 아니라
   * 투찰률로 가린다 — 실격 투찰의 금액 열은 자리표시자다.
   */
  readonly lowestValidRate: ObservedBidRate | null;
  /** 이 업체가 이 회차 명단에 낸 줄 수다. 0이면 넣지 않은 공고다. */
  readonly ownBidCount: number;
  /** 이 업체의 가장 낮은 투찰률이다. 줄은 있지만 쓸 수 있는 투찰률(0 초과 200 미만)이 없으면 null이다. */
  readonly ownLowestRate: ObservedBidRate | null;
  /** 이 업체의 하한 이상 투찰 중 가장 낮은 투찰률이다. 낙찰은 이 값이 `lowestValidRate`와 같은지로 가린다. */
  readonly ownLowestValidRate: ObservedBidRate | null;
  /** 하한 이상 투찰을 낸 업체 수다(한 업체의 여러 줄은 하나). 단독입찰 허용안함 공고에서 1곳이면 eaT는 유찰로 닫는다. */
  readonly validSupplierCount: number;
  /**
   * 단독입찰 처리 방법(`eat:solo-bid-method`)이다. eat-v4 전에 해석된 공고는 관측되지 않아 null이고, 그것은 "허용함"이 아니라
   * 모름이다(AGENTS 3, EAT-249). 원천 코드 `001` 허용함, `002` 허용안함 둘뿐이다(docs/audit-source census).
   */
  readonly soloBid: "allowed" | "not-allowed" | null;
  /**
   * 이 요약 revision에 eaT가 낸 낙찰 결정(`core.award_decision`)이다. 관측되지 않았으면 null이다. 관측된 결정은 우리 계산(하한 위
   * 최저)보다 앞선다 — 적격심사·낙찰자 승계처럼 명단 열로는 설명되지 않는 낙찰이 있기 때문이다.
   */
  readonly awardDecision: { readonly supplierPartyId: bigint; readonly awardedRate: ObservedBidRate } | null;
  /**
   * 낙찰 업체 후보다. 관측된 낙찰 결정의 업체, 없으면 하한 위 최저를 낸 업체 하나다. 그 값을 둘 이상이 냈으면 eaT 추첨을 관측하지
   * 못하므로 null이다. 이름은 그 업체의 가장 최근 명단 줄 라벨이다. 기관별 장부에 낙찰 업체를 물을 때만 읽고 그 밖에는 undefined다.
   */
  readonly winnerParty?: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  /**
   * 명단 줄 수와 원천이 말한 명단 크기다. 원천 크기는 운영에서 null 없이 0으로 오므로 0은 모름이다. 장부 경로가 읽고, 같은 회차
   * 조각을 쓰되 이 칸을 고르지 않는 심화 분석은 undefined다.
   */
  readonly rosterSource?: { readonly rowCount: number; readonly sourceSize: number };
  /**
   * 이 요약 revision의 참가제한지역 코드다. 관측하지 못했으면 null이다. 기관별 장부에 사업장 지역을 물을 때만 읽고 그 밖에는
   * undefined다.
   */
  readonly eligibilityAreas?: readonly CodeReferenceRecord[] | null;
}

/**
 * 계정 이용권 기간 하나다(`app.account_pass`, 반열림 `[시작, 끝)`). 취소한 줄과 해지로 비운 줄(시작 = 끝)은 오지 않는다 —
 * 아무 시각도 품지 않는 줄이 달과 겹친다고 읽히면 값을 받지 않은 달이 이용권 안이 된다.
 */
export interface AccountPassPeriod {
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
}

export interface AuctionLedgerWindow {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

/**
 * 한 읽기 스냅샷에서 부른다. 회차 사실과 이용권 기간이 다른 시점을 보면 방금 해지한 계정의 값을 이용권 안으로 셀 수 있다.
 * 예외 하나: 업체 장부의 닫힌 달 사실은 모듈이 감싼 재사용(ADR 0113 결정 4)이 앞선 스냅샷에서 읽은 값일 수 있다. 키에 활성 회차
 * 요약 build가 들어가 회차 선택은 같고, 그 build에 묶이지 않은 core 칸(낙찰 결정·단독입찰 코드·명단 집계)의 정정만 최대 수명(15분)
 * 늦게 보인다. 이용권 기간과 학습 지정 이력은 늘 이 스냅샷에서 읽으므로 이용권 판정은 어긋나지 않는다.
 * 회차는 활성 회차 요약 build(최신 revision 고정)에서 고르고 격리된 회차는 읽지 않는다.
 */
export interface AuctionLedgerReader {
  /** 활성 회차 요약 build다. 없으면 null이고 장부는 비어 있다. */
  activeRoundSummaryBuildId(snapshot: TransactionHandle): Promise<bigint | null>;
  /** 이 업체가 그 회차의 요약 revision 명단에 줄을 낸 회차만이다(복기·맞춤 시장과 같은 "우리 공고" 정의). */
  findBySupplier(snapshot: TransactionHandle, input: AuctionLedgerWindow & { readonly supplierPartyId: bigint }): Promise<readonly AuctionLedgerFactRecord[]>;
  /** 기관의 개찰 회차 전부를 업체마다 한 줄씩 낸다. 업체가 넣지 않은 회차도 `ownBidCount` 0으로 싣는다. */
  findByOrganization(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly organizationId: bigint;
    readonly supplierPartyIds: readonly bigint[];
    /** 참이면 회차마다 낙찰 업체 후보(`winnerParty`)를 함께 읽는다. 명단을 한 번 더 훑으므로 학교 화면만 켠다. */
    readonly withWinner: boolean;
    /** 참이면 회차마다 참가제한지역 코드(`eligibilityAreas`)를 함께 읽는다. 학교 '기초금액과 참여 업체' 그림만 켠다. */
    readonly withEligibilityAreas?: boolean;
  }): Promise<readonly AuctionLedgerFactRecord[]>;
  organizationExists(snapshot: TransactionHandle, organizationId: bigint): Promise<boolean>;
  /** 워크스페이스의 살아 있는 이용권 기간 전부다. 시작 순이다 — 계정마다 몇 줄 안 된다. */
  listPassPeriods(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly AccountPassPeriod[]>;
  /**
   * 워크스페이스의 학습 지정 이력 전부다(닫힌 줄 포함, 지정 시각 순). 장부가 지난 달의 값 받는 업체를 그 달 기준으로 되짚는 데 쓴다 —
   * 지금 지정만 읽으면 지정을 바꾸는 순간 지난 장부가 뒤집힌다(#628).
   */
  listDesignationPeriods(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly LearnedFirmDesignationPeriod[]>;
}
