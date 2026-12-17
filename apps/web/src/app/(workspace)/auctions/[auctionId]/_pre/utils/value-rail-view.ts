/**
 * @module 책임: 개찰 전 오른쪽 값 칸의 표시 모델 모양을 소유한다. 서버 조립과 브라우저 잎(사업장 고르기)이 같은 모양을 읽는다.
 */
import type { BidValueCellView } from '@/entities/bid-value-cell/utils/present-bid-value';

/** 모델 하나의 줄이다. 값·성적이 없으면 그 칸은 null·`성적 없음`이다. 고르는 단추는 없다(사장님 결정 4). */
export interface RailModelLine {
  readonly modelId: string;
  readonly name: string;
  readonly description: string;
  readonly valueText: string | null;
  readonly winsText: string;
  readonly selected: boolean;
}

/** 사업장 하나의 이번 달 선정과 모델 목록이다(ADR 0124). */
export interface RailModels {
  readonly selectedName: string;
  readonly reasonText: string;
  readonly summaryText: string;
  /** 펼친 목록 머리 한 줄이다. 성적의 표본(넣은 공고 수)과 재생이라는 뜻을 한 번 밝힌다(ui-words 185행, AGENTS 7). */
  readonly basisText: string;
  readonly lines: readonly RailModelLine[];
}

export interface RailBusiness {
  readonly businessId: string;
  readonly name: string;
  readonly cell: BidValueCellView;
  /** 값 모델 목록을 받지 못했거나 업체로 이어지지 않은 사업장은 null이다. */
  readonly models: RailModels | null;
  /** 이 칸의 값을 낸 모델 이름이다. 물러선 값·전국 규칙이면 null이다. */
  readonly producingModel: string | null;
}

/**
 * 값 칸의 상태다. 사업장 목록·값 칸을 못 읽은 것과 사업장이 없는 것은 할 일이 달라 갈래를 나눈다. `closed`는 마감이 지나 값 칸을 더 내지 않는
 * 공고다(서버 `not-open`).
 */
export type ValueRailView =
  | {
      readonly kind: 'values';
      readonly businesses: readonly RailBusiness[];
      readonly computedText: string | null;
    }
  | { readonly kind: 'closed' }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unread' };
