/**
 * @module 책임: 이 학교 지난 낙찰(그림·표·조건·낙찰 업체)의 표시 모델 모양을 소유한다. 서버 조립(`present-past`)과 브라우저 잎이 같은 모양을
 * 읽게 하려고 Temporal을 부르지 않는 파일에 따로 둔다.
 */
import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';

/** 이 학교 지난 낙찰 공고 하나다. 글은 서버가 꼴을 맞췄고, 숫자는 그림 좌표와 조건 거름에만 쓴다. */
export interface PastRow {
  readonly auctionId: string;
  /** 개찰 시각의 밀리초다(그림 가로축). */
  readonly at: number;
  readonly dateText: string;
  readonly baseText: string;
  readonly floorText: string;
  readonly winningText: string;
  /** 낙찰 값 − 하한선(%p, 십진 글)이다. */
  readonly gapPp: string;
  readonly gapText: string;
  readonly bidderText: string;
  readonly winnerName: string | null;
  /** 낙찰 업체가 내 사업장이면 그 사업장 이름이다. 실명 대신 이 이름과 `내 사업장` 표지를 단다. */
  readonly winnerMine: string | null;
  /** 이 공고의 하한율과 같은 하한율인가. 하한율을 모르면 거를 수 없어 false다. */
  readonly sameFloorRate: boolean;
  /** 기초금액이 이 공고의 0.5배~2배 안인가. */
  readonly nearBase: boolean;
  /** 지난 6달(KST) 안인가. */
  readonly recent: boolean;
  /** 사업장 id → 그 사업장의 줄 앞 모양이다. 넣지 않은 공고는 없다. */
  readonly marks: Readonly<Record<string, RowMarkKind>>;
  /** 지금 보는 공고다(개찰 뒤에만 있다). */
  readonly isThis: boolean;
}

export interface MonthTick {
  readonly at: number;
  readonly label: string;
}

export interface PastAwardsView {
  readonly schoolName: string;
  readonly rows: readonly PastRow[];
  readonly axis: {
    readonly from: number;
    readonly to: number;
    readonly ticks: readonly MonthTick[];
  };
  /** 조건 칸 글에 쓰는 이 공고의 기준이다. 하한율을 모르면 하한율 조건 칸을 두지 않는다. */
  readonly floorRateText: string | null;
  /** 지역 점 조회의 기준 값(하한율·기초금액)이다. */
  readonly floorRate: string | null;
  readonly baseAmount: string;
  /** 지역 점을 읽을 참가제한지역이다. 열린 공고 목록에서만 알 수 있어 개찰 뒤나 못 읽으면 null이다. */
  readonly area: { readonly id: string; readonly name: string } | null;
  /** 이 학교 기관 id다. 지역 점에서 이 학교 점을 뺄 때 쓴다. 공고가 기관을 싣지 못했으면 null이다. */
  readonly organizationId: string | null;
}
