/**
 * @module 책임: 도움말 글 한 장의 꼴을 정한다(#1713). 글 속의 표시는 둘이다. `**이름**`은 화면에 보이는 단추 이름이고, `[글](이름)`은 다른 도움말 글로 가는 링크다.
 */
import type { HelpArticleSlug } from '@/routing/help';

/** 움직이거나 서 있는 그림의 이름이다. 모습은 `_picture`가 갖는다. */
export type HelpPictureName =
  | 'login'
  | 'begin'
  | 'register'
  | 'store'
  | 'confirm'
  | 'puzzle'
  | 'pin'
  | 'mark'
  | 'mark-open'
  | 'eat-list'
  | 'eat-door'
  | 'eat-fill'
  | 'eat-amount'
  | 'eatbid-sign-in';

export interface HelpStep {
  /** 글 안의 자리 이름이다. 오른쪽 차례가 이 이름으로 간다. 방금 읽은 글이 숨은 채 남아 있으므로 다른 글의 자리와도 겹치면 안 된다. */
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly picture?: HelpPictureName;
}

/** 단계가 아닌 덧붙임이다. 엣지처럼 일부 사람에게만 필요한 것을 글 끝에 둔다. */
export interface HelpExtra {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface HelpArticle {
  readonly slug: HelpArticleSlug;
  readonly title: string;
  readonly lead: string;
  /** 먼저 해 둘 일이다. */
  readonly before?: string;
  /** 번호마다 그림이 붙는 차례다. */
  readonly steps?: readonly HelpStep[];
  /** 그림 없이 짧게 끝나는 차례다. */
  readonly todo?: readonly string[];
  /** 차례가 없는 사실이다. */
  readonly facts?: readonly string[];
  readonly extra?: HelpExtra;
  /** 찾기에서 이 글로 이어 줄 낱말이다. 제목과 본문에 없는 것만 적는다. */
  readonly words?: string;
}
