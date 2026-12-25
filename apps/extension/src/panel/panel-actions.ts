/** @module 책임: 패널의 단추가 바깥에 부탁할 수 있는 일의 목록(계약)을 소유한다. 크롬 API와 메시지는 controller와 진입점이 맡는다. */
import type { ValueActions } from './value-card';

export interface PanelActions extends ValueActions {
  signIn(): void;
  openSetup(): void;
  register(businessNumber: string): void;
  signOutOnSite(): void;
  retry(): void;
  /** 서버가 이 버전을 막았을 때 새 버전을 받아 달라고 한다(#488). */
  update(): void;
  /** 사이트의 그 공고 상세를 연다(#982). 공고는 우리 숫자 id로만 가리킨다. */
  openAuction(auctionId: string): void;
  /** 사이트의 넣을 공고 목록을 연다(#982). */
  openWork(): void;
}
