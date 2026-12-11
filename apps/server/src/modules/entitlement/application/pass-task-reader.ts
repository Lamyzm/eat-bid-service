/**
 * @module 책임: 운영 할 일 가운데 이용권이 소유한 사실(만료 7일 전·만료됨)과 이용권으로 가르는 고객 집합을 읽는 port를 선언한다
 * (ADR 0094 결정 1, admin-ia spec §3 `할 일 종류의 정의`, #701).
 *
 * 기간 줄은 취소되지 않았고 길이가 0이 아닌 이용권 줄이다(이용권 규칙 `counted`와 같은 정의). 만료일은 마지막 기간 줄 끝의 KST 날 − 1일이다
 * (고객 목록·화면과 같은 읽기). 지금 끝을 만든 해지의 사유가 `환불`이면 만료 두 종류에도 세는 고객에도 들지 않는다 — 돈을 돌려주고 끝낸 고객은 연장 대상이 아니다.
 */
import type { Temporal } from "@eatbid/domain";

import type { OperatorTaskPage, OperatorTaskSlice } from "../../account/application/operator-task-reader";

export interface PassTaskRow {
  readonly workspaceId: bigint;
  /** 마지막 기간 줄의 반열림 끝이다. */
  readonly endsAt: Temporal.Instant;
}

export interface PassTaskWindow {
  readonly now: Temporal.Instant;
  readonly today: Temporal.PlainDate;
}

export interface PassStandingRecord {
  /** 지금을 품는 기간 줄이 있는 계정이다. 연장분만 환불로 무른 계정도 지금 기간이 끝날 때까지 여기에 든다. */
  readonly active: readonly bigint[];
  /** 마지막 기간이 끝난 지 14일 안이고 `환불` 해지로 끝나지 않은 계정이다(만료됨 묶음과 같은 집합). */
  readonly recentlyEnded: readonly bigint[];
  /** 위 두 집합 계정마다 마지막 기간 줄의 반열림 끝이다. 업체 화면 `우리 고객` 줄이 만료일을 쓴다(#712). */
  readonly endsAt: ReadonlyMap<bigint, Temporal.Instant>;
}

export interface PassTaskReader {
  /** 지금 기간이 살아 있고 만료일이 `today`부터 7일 안이며 이어지는 기간이 없는 계정이다. 만료일 가까운 순이다. */
  expiring(window: PassTaskWindow, page: OperatorTaskPage): Promise<OperatorTaskSlice<PassTaskRow>>;
  /** 마지막 기간이 끝났고 만료일이 `today` 14일 전부터 어제 사이인 계정이다. 끝난 날 오래된 순이다. */
  expired(window: PassTaskWindow, page: OperatorTaskPage): Promise<OperatorTaskSlice<PassTaskRow>>;
  standing(window: PassTaskWindow): Promise<PassStandingRecord>;
}
