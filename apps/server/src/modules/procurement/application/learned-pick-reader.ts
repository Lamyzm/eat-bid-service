/**
 * @module 책임: 활성 학습 맞춤 값 build에서 (업체, 공고 목록)의 값과 그 값이 지금도 유효한지를 읽는 port와 record를 정의한다(ADR 0076 결정 6).
 *
 * 워크스페이스를 받지 않는다. 같은 업체·같은 공고·같은 build면 누가 물어도 같은 값이어야 운영자 둘러보기(#251)와 사장님 화면이 같은
 * 값을 본다. 스위치·등록 연결·물러서기는 이 port 밖의 판단이다.
 */
import type { CanonicalDecimal, Temporal } from "@eatbid/domain";

import type { KstMonth } from "../domain/kst-month";

/** 값을 계산한 모형 한 벌의 근거다. 가중치는 서버가 읽지 않는다 — 값은 dataplane이 계산했다. */
export interface LearnedPickModelRecord {
  readonly modelBuildId: bigint;
  /** 모형 가중치의 sha256(소문자 16진수 64자)이다. 판은 앞 12자리다. */
  readonly sha256: string;
  /** 운영 학습 모형인지, 연구 동결본을 옮긴 모형인지다. */
  readonly trainedBy: "operational" | "research-freeze";
  /** 모형 build의 계산 판(`mart.build.calc_version`)이다. */
  readonly codeVersion: string;
  readonly openedMonth: KstMonth;
  readonly trainingFromMonth: KstMonth;
  readonly trainingThroughMonth: KstMonth;
  readonly validationMonth: KstMonth;
  readonly validationRatioToB0: CanonicalDecimal;
}

/**
 * 공고 하나의 읽기 결과다. 값 줄이 있어도 그 줄이 쓴 개정본과 지금 최신 개정본(관측 번호 순)의 입력 열이 다르면
 * `auction-inputs-changed`다. 값 줄이 없으면 계산에 쓸 활성 모형이 있는지를 함께 알려 물러선 까닭을 구분할 수 있게 한다. 값 작업은 다음 달에 개찰하는
 * 공고도 활성 모형으로 계산하므로 공고의 개찰 달은 묻지 않는다(ADR 0148 결정 2).
 */
export type LearnedPickLookup =
  | {
    readonly kind: "value";
    /** 고른 배수(0.0001 단위 정수, 9800~10040)다. */
    readonly multipleTenThousandths: number;
    /** 기억 공고 수다. 장부의 근거 열로 남긴다. */
    readonly memoryRounds: number;
    readonly model: LearnedPickModelRecord;
  }
  | { readonly kind: "auction-inputs-changed" }
  | { readonly kind: "no-value"; readonly modelAvailable: boolean };

export interface LearnedPickValues {
  /** 활성 값 build다. 아직 한 번도 계산하지 않았으면 null이고 모든 공고가 `no-value`다. */
  readonly valueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  /** 물은 공고마다 한 줄이다. 최신 개정본이 없는 공고는 빠질 수 있고, 호출자는 그것을 값 없음으로 본다. */
  readonly byAuction: ReadonlyMap<bigint, LearnedPickLookup>;
}

export interface LearnedPickReader {
  read(input: { readonly supplierPartyId: bigint; readonly auctionAttemptIds: readonly bigint[] }): Promise<LearnedPickValues>;
}

/** 계정의 업체 전부를 한 번에 묻는 값 결정(`DecideLearnedPick.decideForWorkspace`)이 쓰는 port다. 업체 하나만 보는 장부·성적은 `read`만 쓴다. */
export interface LearnedPickFirmsReader extends LearnedPickReader {
  /**
   * 업체마다 `read`와 같은 값을 한 번에 읽는다. 업체마다 따로 읽으면 넣을 공고 한 요청의 문장 수가 계정의 업체 수에 비례해 는다(#1046).
   * 물은 업체는 모두 열쇠로 있다. 업체 하나의 값 줄이 계약을 어기면 그 업체만 null이다 — 따로 읽을 때처럼 그 업체만 물러서게 한다.
   */
  readFirms(input: {
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, LearnedPickValues | null>>;
}
