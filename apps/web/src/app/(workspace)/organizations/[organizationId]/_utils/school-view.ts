/**
 * @module 책임: 학교 상세의 표시 모델 모양(머리·열린 공고·지난 공고 줄·자주 넣는 업체·참가제한지역)을 소유한다. 서버 조립(`present-*`)과
 * 브라우저 잎(사업장 고르기·조건)이 같은 모양을 읽게 하려고 Temporal을 부르지 않는 파일에 따로 둔다.
 */
import type { ResultState } from '@/entities/auction-ledger/utils/ledger-result';
import type { BidValueCellView } from '@/entities/bid-value-cell/utils/present-bid-value';
import type { RowMarkKind } from '@/entities/row-mark/utils/present-row-mark';
import type { AuctionRoute } from '@/routing/auction';

/** 원본 업체로 이어진 내 사업장이다. 이름은 eaT 명단의 업체명이고, 없으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
export interface SchoolBusiness {
  readonly businessId: string;
  readonly name: string;
}

export interface SchoolHeading {
  readonly name: string;
  /** 지난 1년 공고가 가장 많이 건 참가제한지역 이름이다. 학교 주소가 아직 없어 위치 대신 쓴다. 모르면 null이다. */
  readonly areaText: string | null;
  /** 학교 이름으로 찾는 바깥 지도 주소다. */
  readonly mapHref: string;
}

/** 사업장 하나가 이 공고에 넣은 값이다. 넣지 않은 공고에는 없다. */
export interface OwnBid {
  /** 넣은 값 %(소수 셋)이다. 예정가격을 몰라 %로 못 옮기면 null이다. */
  readonly valueText: string | null;
  /** 넣은 값 − 하한선(%p)이다. 그림의 자리와 하한 위아래에만 쓴다. 둘 중 하나를 모르면 null이다. */
  readonly gapPp: string | null;
  /** 화면에 적힌 두 값을 뺀 차이다. 글은 이것으로 적는다. */
  readonly shownGapPp: string | null;
  readonly mark: RowMarkKind | null;
  readonly below: boolean;
}

/** 공고 하나에서 사업장 하나의 결과다(결과 화면과 같은 판정). 내 값은 넣지 않았으면, eatbid 값은 값이 없었으면 null이다. */
export interface BusinessResult {
  readonly own: ResultState | null;
  readonly eatbid: ResultState | null;
}

/** 지난 공고 하나다. 글은 서버가 꼴을 맞췄고, 숫자는 그림 좌표와 조건 거름에만 쓴다. */
export interface PastRow {
  readonly auctionId: string;
  readonly href: AuctionRoute;
  /** 개찰 시각의 밀리초다(그림 가로축). */
  readonly at: number;
  readonly dateText: string;
  readonly title: string;
  readonly bidNo: string | null;
  /** 기초금액(원)이다. 산점도 가로 좌표와 머리 `기초금액 가운데`의 줄 고르기 순서로만 쓰고, 보이는 글은 `baseText`다. */
  readonly base: number;
  readonly baseText: string;
  /** 명단 업체 수다. 명단을 관측하지 못해 0이면 null이다(0을 "아무도 안 넣음"으로 읽지 않는다). */
  readonly bidders: number | null;
  readonly biddersText: string;
  /** 하한율(십진 글)이다. 모르면 null이라 하한율 조건에 걸리지 않는다. */
  readonly floorRate: string | null;
  readonly outcome: 'awarded' | 'failed' | 'unknown';
  readonly winningText: string | null;
  readonly floorText: string | null;
  /** 낙찰 값 − 하한선(%p, 십진 글)이다. 그림의 자리에만 쓴다. 낙찰이 아니거나 둘 중 하나를 모르면 null이다. */
  readonly gapPp: string | null;
  /** 화면에 적힌 두 값을 뺀 차이다. 글은 이것으로 적는다. */
  readonly shownGapPp: string | null;
  readonly gapText: string | null;
  /** 낙찰 업체 실명이다. 내 사업장이면 계정이 부르는 사업장 이름이고 `winnerMine`이 참이다. */
  readonly winnerName: string | null;
  /**
   * 낙찰 업체를 묶는 열쇠(원본 업체 id)다. 이름으로 묶으면 같은 이름의 다른 업체가 합쳐진다(AGENTS 2). 낙찰이 아니거나 누가 땄는지
   * 가릴 수 없으면 null이다.
   */
  readonly winnerKey: string | null;
  readonly winnerMine: boolean;
  /** 지난 6달(KST) 안인가. */
  readonly recent: boolean;
  readonly own: Readonly<Record<string, OwnBid>>;
  readonly results: Readonly<Record<string, BusinessResult>>;
}

export interface MonthTick {
  readonly at: number;
  readonly label: string;
}

export interface RateChoice {
  readonly value: string;
  readonly text: string;
}

export interface PastView {
  readonly rows: readonly PastRow[];
  readonly axis: {
    readonly from6m: number;
    readonly from12m: number;
    readonly to: number;
    readonly ticks: readonly MonthTick[];
  };
  /** 이 학교 공고의 하한율이다. 공고가 많은 순이고 첫 칸이 기본이다. */
  readonly rates: readonly RateChoice[];
}

export interface OpenNoticeRow {
  readonly auctionId: string;
  readonly href: AuctionRoute;
  readonly closeText: string;
  readonly leftText: string | null;
  readonly soon: boolean;
  readonly title: string;
  readonly detailText: string;
  /** 기초금액(원)이다. 산점도의 열린 공고 세로선 자리로만 쓴다. 모르면 null이다. */
  readonly base: number | null;
  readonly baseText: string | null;
  /** 사업장 id → 값 칸이다. 값 칸을 못 읽었으면 null이다. */
  readonly values: Readonly<Record<string, BidValueCellView>> | null;
}

export type OpenNoticesView =
  | { readonly kind: 'rows'; readonly rows: readonly OpenNoticeRow[] }
  | { readonly kind: 'failed' };

export interface BidderLine {
  readonly key: string;
  readonly name: string;
  readonly mine: boolean;
  readonly bidCount: number;
  readonly wonCount: number;
}

export type BiddersView =
  | {
      readonly kind: 'bidders';
      readonly lines: readonly BidderLine[];
      /** 명단을 센 공고 수다(머리 글 `참여 명단이 나온 공고 N건 중`). */
      readonly auctionCount: number;
    }
  | { readonly kind: 'failed' };

export interface AreaLine {
  readonly key: string;
  readonly name: string;
  readonly auctionCount: number;
}

export type AreasView =
  | { readonly kind: 'areas'; readonly lines: readonly AreaLine[] }
  | { readonly kind: 'failed' };

export interface SchoolBoard {
  readonly kind: 'ready';
  readonly heading: SchoolHeading;
  readonly businesses: readonly SchoolBusiness[];
  readonly open: OpenNoticesView;
  readonly past: PastView;
  readonly bidders: BiddersView;
  readonly areas: AreasView;
}
