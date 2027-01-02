/**
 * @module 책임: 도움말 글 한 장의 꼴을 정한다(#1713). 글 속의 표시는 둘이다. `**이름**`은 화면에 보이는 단추 이름이고, `[글](이름)`은 다른 도움말 글로 가는 링크다.
 */
import type { HelpArticleRoute, HelpArticleSlug } from '@/routing/help';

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

/** 다른 글로 가는 행 하나다. `note`는 그 글이 어느 자리의 일인지 말한다. */
export interface HelpRow {
  readonly title: string;
  readonly note: string;
  readonly href: HelpArticleRoute;
}

/** 단계가 아닌 덧붙임이다. 엣지처럼 일부 사람에게만 필요한 차례(`lines`)나, 막힌 사람이 갈 글(`rows`)을 글 끝에 둔다. */
export type HelpExtra = { readonly id: string; readonly title: string } & (
  | { readonly lines: readonly string[] }
  | { readonly rows: readonly HelpRow[] }
);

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
  /** 찾기에서 이 글로 이어 줄 낱말이다. 제목에 없는 것만 적는다. 본문에만 있는 말도 다른 말과 섞어 적을 것이면 적는다. */
  readonly words?: string;
}

/** 제목을 뺀, 글에 적힌 모든 글이다. 찾기와 링크 검사가 함께 읽는다. 글에 자리를 더하면 여기에도 더해야 찾을 수 있다. */
export function articleTexts({
  lead,
  before,
  steps = [],
  todo = [],
  facts = [],
  extra
}: HelpArticle): readonly string[] {
  return [
    lead,
    ...(before === undefined ? [] : [before]),
    ...steps.flatMap(({ title, text }) => [title, text]),
    ...todo,
    ...facts,
    ...(extra === undefined ? [] : [extra.title, ...extraTexts(extra)])
  ];
}

function extraTexts(extra: HelpExtra): readonly string[] {
  return 'lines' in extra ? extra.lines : extra.rows.map(({ title }) => title);
}
