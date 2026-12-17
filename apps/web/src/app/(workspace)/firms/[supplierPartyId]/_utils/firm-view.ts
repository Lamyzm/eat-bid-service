/**
 * @module 책임: 업체 상세 화면이 그리는 표시 모델(머리·보는 범위·요약·달 막대·넣은 값 그림·넣은 공고 표·품목·오른쪽 열)의 꼴을 한곳에 둔다.
 * 표시 모델 함수와 그리기 컴포넌트가 같은 이름으로 만난다.
 */
import type { AnalysisRoute } from '@/routing/analysis';
import type { AuctionRoute } from '@/routing/auction';
import type { FirmRoute } from '@/routing/firm';
import type { SchoolRoute } from '@/routing/school';
import type { FactItem } from '@/shared/ui/fact-list';

export interface FirmHeadingView {
  readonly name: string;
  /** 이 업체가 이 계정의 사업장이면 그 사업장 이름이다. 다른 계정의 고객인지는 어디에도 없다. */
  readonly mine: string | null;
  readonly mainArea: { readonly text: string; readonly href: AnalysisRoute } | null;
  readonly facts: readonly FactItem[];
}

export interface ScopeChipView {
  readonly key: string;
  readonly label: string;
  readonly href: FirmRoute;
  readonly current: boolean;
}

export interface FirmScopeView {
  readonly periods: readonly ScopeChipView[];
  readonly bundles: readonly ScopeChipView[];
  /** 12달이 비어 2년으로 열었을 때 한 줄이다. */
  readonly widenedNote: string | null;
}

export interface FirmSummaryView {
  readonly auctionNumber: string;
  readonly stats: readonly { readonly term: string; readonly detail: string }[];
  /** 근거 한 줄(개찰 기간·이 묶음 공고·모든 묶음 공고·기준 시각)이다. */
  readonly basis: readonly FactItem[];
}

export interface MonthBarView {
  readonly key: string;
  readonly label: string;
  readonly auctionCount: number;
  readonly wonCount: number;
}

export interface FirmMonthsView {
  readonly bars: readonly MonthBarView[];
  readonly max: number;
  readonly totalText: string;
}

export interface ItemBarView {
  readonly key: string;
  readonly label: string;
  readonly countText: string;
  /** 가장 많은 품목 대비 0~100이다. */
  readonly percent: number;
  readonly unknown: boolean;
}

export interface FirmItemsView {
  readonly note: string;
  readonly bars: readonly ItemBarView[];
}

export interface SchoolLineView {
  readonly key: string;
  readonly name: string;
  readonly href: SchoolRoute;
  readonly detail: string;
}

export interface WinnerLineView {
  readonly key: string;
  readonly name: string;
  /** 이 계정 사업장이면 링크 없이 `내 사업장` 표지를 단다. */
  readonly href: FirmRoute | null;
  readonly mine: boolean;
  readonly countText: string;
}

/** 넣은 값 그림의 점 하나다. `y`는 기초금액 대비 %의 근삿값(그림 좌표용)이고 글은 `rateText`다. */
export interface ValuePointView {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly kind: 'awarded' | 'above' | 'below' | 'other';
  readonly label: string;
}

export interface FirmValuesView {
  readonly points: readonly ValuePointView[];
  readonly xDomain: readonly [number, number];
  readonly yDomain: readonly [number, number];
  /** y 범위 밖이라 그리지 않은 점 수다. */
  readonly outside: number;
  /** 옆 분포 막대(0.1%p 칸)다. 아래 값부터다. */
  readonly bins: readonly { readonly from: number; readonly count: number }[];
  /** 고른 공고 하나(가장 최근 낙찰, 없으면 가장 최근)의 하한선 눈금이다. */
  readonly floorMark: { readonly x: number; readonly y: number; readonly text: string } | null;
  readonly summary: string;
  /** 그림을 그리기에 공고가 모자라면(5건 미만) 그림을 빼고 표만 둔다. */
  readonly tooFew: boolean;
  readonly monthTicks: readonly { readonly x: number; readonly label: string }[];
}

export interface FirmBidRowView {
  readonly key: string;
  readonly dateText: string;
  readonly school: string;
  readonly href: AuctionRoute;
  readonly organizationId: string;
  readonly valueText: string;
  readonly resultText: string;
  readonly resultTone: 'awarded' | 'below' | 'plain';
  readonly gapText: string;
  readonly awardedText: string;
  readonly floorText: string;
  readonly winner: { readonly name: string; readonly mine: boolean } | null;
  readonly participantsText: string;
  readonly awarded: boolean;
}

export interface FirmBidsView {
  readonly rows: readonly FirmBidRowView[];
  readonly totalCount: number;
  /** 서버가 더 가진 줄이 있어 표가 다 싣지 못했을 때 한 줄이다. */
  readonly truncatedNote: string | null;
}

export type FirmBoard = {
  readonly kind: 'ready';
  readonly heading: FirmHeadingView;
  readonly scope: FirmScopeView;
  readonly summary: FirmSummaryView;
  readonly months: FirmMonthsView;
  readonly values: FirmValuesView;
  readonly bids: FirmBidsView;
  readonly items: FirmItemsView;
  readonly schools: readonly SchoolLineView[];
  readonly winners: readonly WinnerLineView[];
  readonly sourceText: string;
};
