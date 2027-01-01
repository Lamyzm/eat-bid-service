/**
 * @module 책임: 도움말 글을 찾는 묶음 여섯과 그 차례, 묶음 안에서 글을 부르는 이름을 소유한다(#1596). 앞의 넷은 화면에 뜬 문구로, 뒤의 둘은 글
 * 제목으로 찾는다.
 *
 * 문구는 상태 사전(`CUSTOMER_STATES`)에서 읽는다. 사장님이 패널에서 본 글자와 여기 글자가 한 글자라도 다르면 찾지 못하므로 사본을 두지
 * 않는다. 어디에 뜨는지(`where`)만 이 화면이 정한다.
 */
import type { Temporal } from '@eatbid/domain';
import {
  CUSTOMER_STATES,
  customerStateCopy,
  HELP_GUIDE_ANCHORS,
  type CustomerStateCode,
  type HelpAnchor
} from '@eatbid/state-words';

import type { HelpArticle, HelpArticleId } from './help-guide';

/** 설치 안내는 글이 아니라 사진으로 넘기는 화면이지만 처음 쓰는 차례에 함께 선다. */
export type HelpTopicId = HelpArticleId | typeof HELP_GUIDE_ANCHORS.install;

export const HELP_INSTALL_TITLE = '확장 설치';

/** 화면에 뜬 문구 하나다. */
export interface HelpSign {
  /** 문구의 도움말 anchor이자 글 id다. 확장이 `/help#<id>`로 연다. */
  readonly id: HelpAnchor;
  readonly code: CustomerStateCode;
  /**
   * 패널(또는 웹 칸)에 보이는 글 그대로다. `null`은 오늘 날짜로 그 자리에서 만드는 만료 표지다(`passEndingSign`) — 고정 날짜를 박으면
   * 며칠 뒤에는 이미 지난 날짜가 되어 사장님 패널과 달라 보인다.
   */
  readonly sign: string | null;
  /** 문구가 뜨는 자리다. */
  readonly where: string;
}

export interface HelpGroupItem {
  readonly id: HelpTopicId;
  /** 목록에서 부르는 이름이다. `null`은 만료 표지다. */
  readonly name: string | null;
  /** 문구가 뜨는 자리다. 글 제목으로 찾는 묶음에는 없다. */
  readonly where: string | null;
}

export interface HelpGroup {
  /** 묶음을 펼친 주소의 이름이다. 글 id와 겹치지 않는다. */
  readonly id: string;
  readonly title: string;
  readonly items: readonly HelpGroupItem[];
}

type FixedTitleCode =
  | 'value.not-yet'
  | 'value.not-offered'
  | 'value.area-unset'
  | 'value.pass-waiting'
  | 'value.pass-ended'
  | 'business.checking'
  | 'business.other-owner'
  | 'business.unregistered'
  | 'firm.unobserved'
  | 'eatbid.sign-in'
  | 'eatbid.setup'
  | 'eatbid.forbidden'
  | 'eat.sign-in'
  | 'eat.open-detail';

/** 패널 판의 제목이 곧 문구다(확장 `stateCard`가 `title`을 그린다). */
function sign(code: FixedTitleCode, where: string): HelpSign {
  const state = CUSTOMER_STATES[code];
  const title = state.title;
  if (typeof title !== 'string' || state.help === undefined) {
    throw new Error(`상태 사전 ${code}는 고정 제목과 도움말 anchor가 있어야 찾을 문구가 된다`);
  }
  return { id: state.help, code, sign: title, where };
}

/**
 * 만료 표지는 패널이 사업장 이름 줄 끝에 칩(`label`)으로 그리므로 칩 글을 쓴다. 날짜는 오늘부터 7일 안의 보기 날짜이고, 글 꼴은 사전이 만든다.
 */
export function passEndingSign(today: Temporal.PlainDate): string {
  const copy = customerStateCopy('value.pass-ending', { expiresOn: today.add({ days: 6 }), today });
  return copy.label ?? copy.title;
}

/** 곳 수가 바뀌는 문구는 보기 사업장 둘로 사전 글을 만든다. 이름은 제목에 나오지 않는다. */
const CHECKING_SOME: HelpSign = {
  id: 'business-checking-some',
  code: 'business.checking-some',
  sign: customerStateCopy('business.checking-some', { businesses: ['보기', '보기'] }).title,
  where: '넣을 공고 화면'
};

const PASS_ENDING: HelpSign = {
  id: 'value-pass-ending',
  code: 'value.pass-ending',
  sign: null,
  where: '값 아래'
};

interface SignGroup {
  readonly id: string;
  readonly title: string;
  readonly signs: readonly HelpSign[];
}

const SIGN_GROUPS: readonly SignGroup[] = [
  {
    id: 'values',
    title: '값이 안 뜰 때',
    signs: [
      sign('value.not-yet', '공고 상세 화면'),
      sign('value.not-offered', '공고 상세 화면'),
      sign('value.area-unset', '넣을 공고 화면')
    ]
  },
  {
    id: 'accounts',
    title: '로그인·계정',
    signs: [
      sign('eatbid.sign-in', '패널'),
      sign('eat.sign-in', '패널'),
      sign('eat.open-detail', '패널'),
      sign('eatbid.forbidden', '패널'),
      sign('eatbid.setup', '패널')
    ]
  },
  {
    id: 'businesses',
    title: '사업장',
    signs: [
      sign('business.unregistered', '패널'),
      sign('business.checking', '패널과 넣을 공고 화면'),
      CHECKING_SOME,
      sign('business.other-owner', '패널'),
      sign('firm.unobserved', '내 계정 화면')
    ]
  },
  {
    id: 'passes',
    title: '이용권',
    signs: [
      sign('value.pass-waiting', '패널과 내 계정 화면'),
      PASS_ENDING,
      sign('value.pass-ended', '패널')
    ]
  }
];

export const HELP_SIGNS: readonly HelpSign[] = SIGN_GROUPS.flatMap((group) => group.signs);

/** 처음 쓰는 사람이 차례로 읽는 글이다. `이용권 없음` 문구의 글(`이용권과 입금`)이 둘째를 겸한다(#706). */
const START_TOPICS: readonly HelpTopicId[] = [
  'sign-in-and-register',
  'value-pass-waiting',
  HELP_GUIDE_ANCHORS.install,
  HELP_GUIDE_ANCHORS.openPanel
];

const OTHER_TOPICS: readonly HelpTopicId[] = ['other-account', 'extend', 'cancel'];

export function helpTopicTitle(id: HelpTopicId, articles: readonly HelpArticle[]): string {
  if (id === HELP_GUIDE_ANCHORS.install) return HELP_INSTALL_TITLE;
  const found = articles.find((item) => item.id === id);
  if (found === undefined) throw new Error(`도움말 글 ${id}가 없다`);
  return found.title;
}

export function helpGroups(articles: readonly HelpArticle[]): readonly HelpGroup[] {
  const titled = (id: HelpTopicId): HelpGroupItem => ({
    id,
    name: helpTopicTitle(id, articles),
    where: null
  });
  return [
    ...SIGN_GROUPS.map((group) => ({
      id: group.id,
      title: group.title,
      items: group.signs.map((item) => ({ id: item.id, name: item.sign, where: item.where }))
    })),
    // 준비 순서 블록 끝의 `도움말` 링크가 이 묶음으로 온다.
    { id: HELP_GUIDE_ANCHORS.start, title: '처음 시작할 때', items: START_TOPICS.map(titled) },
    { id: 'others', title: '그 밖의 도움말', items: OTHER_TOPICS.map(titled) }
  ];
}

/** 화면에 뜬 문구로 찾는 글이 아니면 옆에 함께 보일 묶음이다. 두 묶음에 든 글은 문구를 그림으로 보이므로 문구 쪽이 먼저다. */
export function helpGroupOf(id: HelpArticleId, groups: readonly HelpGroup[]): HelpGroup {
  const found = groups.find((group) => group.items.some((item) => item.id === id));
  if (found === undefined) throw new Error(`도움말 글 ${id}가 어느 묶음에도 없다`);
  return found;
}

/** 글마다 한 번씩이다. 두 묶음에 든 글은 화면에 뜬 문구로 부르는 쪽을 남긴다. */
export function helpTopics(groups: readonly HelpGroup[]): readonly HelpGroupItem[] {
  const topics = new Map<HelpTopicId, HelpGroupItem>();
  for (const item of groups.flatMap((group) => group.items)) {
    if (!topics.has(item.id)) topics.set(item.id, item);
  }
  return [...topics.values()];
}
