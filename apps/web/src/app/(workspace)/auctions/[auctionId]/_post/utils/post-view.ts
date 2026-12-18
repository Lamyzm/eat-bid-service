/**
 * @module 책임: 개찰 뒤 판(값이 놓인 자리·하한선 둘레·명단·내 결과)의 표시 모델 모양을 소유한다. 서버 조립과 브라우저 잎이 같은 모양을 읽게
 * Temporal을 부르지 않는 파일에 둔다. % 값은 십진 글이고 그림 좌표만 마지막에 숫자로 옮긴다.
 */
import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';

/** 값 자리 그림의 표지 하나다. `mine`은 내 사업장이 넣은 값, `shown`은 그때 보인 eatbid 값(넣은 값과 다를 때만)이다. */
export interface PlaceMark {
  readonly id: string;
  readonly kind: 'mine' | 'shown';
  readonly businessId: string;
  readonly number: number;
  readonly name: string;
  readonly rate: string;
  readonly tail: string;
  readonly under: boolean;
}

export interface ValuePlaceView {
  readonly floor: string;
  readonly floorText: string;
  readonly winning: string | null;
  readonly winningText: string | null;
  readonly marks: readonly PlaceMark[];
  /** 다른 업체가 넣은 값이다(낙찰·내 사업장 뺌). 범위 밖은 빼고 건수로 센다. */
  readonly others: readonly string[];
  readonly axis: { readonly min: string; readonly max: string };
  /** `범위 밖 업체 · 90.700% 넘는 7곳 · 89.900% 아래 21곳`, 범위 밖이 없으면 null이다. */
  readonly outsideText: string | null;
}

export interface SpreadBin {
  readonly fromPp: string;
  readonly count: number;
}

export interface FloorSpreadView {
  readonly bins: readonly SpreadBin[];
  readonly binText: string;
  readonly minPp: string;
  readonly maxPp: string;
  readonly totalText: string;
  readonly outsideText: string | null;
  /** 낙찰 업체의 하한선과 차이다. 그림 위에 `낙찰` 표지로 선다. 낙찰을 모르면 null이다. */
  readonly winnerGapPp: string | null;
  readonly marks: readonly {
    readonly id: string;
    /** 등록 순번이다. 그림 위 표지 이름표이고 오른쪽 내 결과 줄 번호와 같다. */
    readonly number: number;
    readonly name: string;
    readonly gapPp: string;
    readonly under: boolean;
  }[];
  readonly stats: readonly { readonly term: string; readonly detail: string }[];
}

export interface RosterRowView {
  readonly key: string;
  readonly rankText: string;
  readonly name: string;
  readonly mine: boolean;
  readonly mark: RowMarkKind | null;
  readonly rateText: string;
  readonly amountText: string;
  readonly resultText: string;
  readonly gapText: string;
}

export interface RosterView {
  readonly above: readonly RosterRowView[];
  readonly below: readonly RosterRowView[];
  readonly floorText: string | null;
  readonly summaryText: string;
}

export interface MyResultView {
  readonly businessId: string;
  readonly number: number;
  readonly name: string;
  readonly mark: RowMarkKind;
  readonly valueText: string | null;
  /** 값 자리에 값 대신 서는 상태 글(`명단 나오기 전`)이다. */
  readonly statusText: string | null;
  readonly lines: readonly string[];
  /** 명단이 오면 채워질 줄 수다. 그만큼 회색 막대로 자리를 잡아 명단이 와도 칸이 덜 늘어난다. */
  readonly pendingLines: number;
  /** 그때 보인 eatbid 값 줄이다(`eatbid 값 90.118% · 다르게 넣음`). 값이 없었으면 까닭 글이다. */
  readonly shown: { readonly valueText: string | null; readonly rest: string } | null;
  readonly under: boolean;
}

export interface MyResultsView {
  readonly results: readonly MyResultView[];
  /** 넣지 않은 사업장이다. 접은 줄 `안 넣음 N곳`으로 둔다. */
  readonly notBid: readonly { readonly businessId: string; readonly name: string }[];
}

/** 개찰 뒤 판 갈래다. 명단 대기·명단(낙찰)·유찰(결과 모름 포함)마다 그리는 판이 다르다. */
export type PostBodyView =
  | { readonly kind: 'roster-waiting'; readonly expectedText: string; readonly mine: MyResultsView }
  | {
      readonly kind: 'roster';
      readonly place: ValuePlaceView | null;
      readonly spread: FloorSpreadView | null;
      readonly roster: RosterView | null;
      readonly mine: MyResultsView;
    }
  | {
      readonly kind: 'failed';
      readonly title: string;
      readonly detail: string | null;
      readonly roster: RosterView | null;
      readonly mine: MyResultsView;
    };
