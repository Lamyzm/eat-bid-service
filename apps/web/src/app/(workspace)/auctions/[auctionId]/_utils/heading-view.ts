/**
 * @module 책임: 공고 상세 머리(학교 이름·기초금액·둘째 줄·오른쪽 사실 칸·학교 위치)와 같은 날 이 학교 공고 칸의 표시 모델 모양을 소유한다.
 */
import type { AuctionRoute } from '@/routing/auction';
import type { SchoolRoute } from '@/routing/school';

export interface HeadingView {
  readonly name: string;
  /** 학교 화면 주소다. 공고가 기관을 싣지 못했으면 null이라 이름을 링크로 두지 않는다. */
  readonly schoolHref: SchoolRoute | null;
  readonly baseText: string;
  /** 기초금액 옆 짧은 글들(`3일 1시간 남음`·공고번호)이다. */
  readonly notes: readonly {
    readonly text: string;
    readonly tone: 'plain' | 'soon' | 'quiet' | 'badge';
  }[];
  /** 오른쪽 사실 칸이다. 값이 null이면 명단이 오기 전이라 자리만 잡아 둔다 — 명단이 들어와도 머리 높이가 그대로다. */
  readonly facts: readonly { readonly term: string; readonly detail: string | null }[];
  /** 학교 위치 한 줄이다. 시군구를 모르면 null이라 줄을 두지 않는다. */
  readonly location: { readonly text: string; readonly mapHref: string } | null;
}

export interface SameDayLine {
  readonly auctionId: string;
  readonly href: AuctionRoute;
  /** 품목이다. 판 폭에 들어가게 공고 이름 대신 품목을 쓰고(core9 시안), 품목이 없으면 공고명을 쓴다(#1136). */
  readonly itemText: string;
  readonly amountText: string;
  /** 품목 아래 사실 줄이다. 개찰 전에는 없고 개찰 뒤에는 두 줄이다. */
  readonly detail: readonly string[];
}
