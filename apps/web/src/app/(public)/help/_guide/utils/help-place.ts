/**
 * @module 책임: 주소의 `#` 이름이 도움말의 어느 화면을 여는지 정한다(ADR 0096 결정 3, #1596). 글 id면 그 글, `install`이면 설치 안내, 묶음
 * 이름이면 첫 화면에서 그 묶음을 펼친 모습이고, 모르는 이름이면 첫 화면이다.
 */
import { HELP_GUIDE_ANCHORS } from '@eatbid/state-words';

/** 첫 화면과 그 안의 찾기 칸이다. 묶음·글의 이름과 겹치지 않는다. */
export const HELP_HOME_ID = 'help';
export const HELP_FIND_ID = 'find';

export interface HelpPlace {
  /** 보일 화면의 element id다. */
  readonly screen: string;
  /** 첫 화면에서 펼친 묶음이다. */
  readonly group: string | null;
}

export interface HelpPlaceNames {
  readonly articles: readonly string[];
  readonly groups: readonly string[];
}

export function helpPlaceOf(hash: string, names: HelpPlaceNames): HelpPlace {
  if (hash === HELP_GUIDE_ANCHORS.install || names.articles.includes(hash))
    return { screen: hash, group: null };
  return { screen: HELP_HOME_ID, group: names.groups.includes(hash) ? hash : null };
}
