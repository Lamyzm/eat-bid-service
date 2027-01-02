/**
 * @module 책임: 화면에 뜨는 글과 그 답(할 일)을 소유한다(#1713). 글은 상태 사전(`CUSTOMER_STATES`)에서 읽는다. 사이트와 확장이 같은 사전으로 그리므로, 여기 옮겨 적으면 한쪽만
 * 바뀌었을 때 고객이 본 글을 도움말에서 찾지 못한다. 어디에 뜨는지(`place`)와 할 일만 이 파일이 정한다.
 */
import {
  CUSTOMER_STATES,
  FLOOR_88_NO_VALUE,
  NO_VALUE_WORD,
  customerStateCopy,
  type CustomerStateCode,
  type HelpAnchor
} from '@eatbid/state-words';

import { buildHelpArticleRoute } from '@/routing/help';

import type { HelpArticle, HelpRow } from './help-article';

/** 글이 뜨는 사이트 화면과 그 이름이다. */
export const SIGN_SCREENS = {
  auction: '공고 상세',
  work: '넣을 공고',
  account: '내 계정'
} as const;

export interface SignPlace {
  /** 사람에게 보일 자리 이름이다. */
  readonly where: string;
  /** 글이 뜨는 사이트 화면이다. eaT 옆에 선 확장에 뜨면 null이다. 그림도 이 값으로 그릴 창을 고른다. */
  readonly screen: keyof typeof SIGN_SCREENS | null;
}

const PANEL: SignPlace = { where: 'eatbid 확장', screen: null };
const onSite = (screen: keyof typeof SIGN_SCREENS): SignPlace => ({
  where: `${SIGN_SCREENS[screen]} 화면`,
  screen
});
const AUCTION = onSite('auction');

export interface HelpSign {
  /** 글 이름이 곧 답의 주소다. */
  readonly slug: HelpAnchor;
  readonly code: CustomerStateCode;
  /** 화면에 뜨는 글이다. 답의 제목으로 그대로 쓴다. */
  readonly title: string;
  readonly place: SignPlace;
  /** 같은 일을 다른 자리에서 짧게 말하는 글이다. */
  readonly also: readonly string[];
}

/** `이용권 만료`처럼 사실에 따라 바뀌지 않는 제목이다. 사전이 바뀌면 화면을 만들 때 바로 드러난다. */
function fixedSign(
  code: CustomerStateCode,
  place: SignPlace,
  also: readonly string[] = []
): HelpSign {
  const { title, label, help } = CUSTOMER_STATES[code];
  if (typeof title !== 'string' || help === undefined) {
    throw new Error(`상태 사전 ${code}에 고정된 제목과 도움말 글 이름이 있어야 한다`);
  }
  return {
    slug: help,
    code,
    title,
    place,
    also: [...(typeof label === 'string' && label !== title ? [label] : []), ...also]
  };
}

/** 곳 수에 따라 바뀌는 글이라 보기로 두 곳을 넣는다. 찾기는 숫자를 빼고 한 번 더 견준다. */
const CHECKING_SOME: HelpSign = {
  slug: 'business-checking-some',
  code: 'business.checking-some',
  title: customerStateCopy('business.checking-some', { businesses: ['', ''] }).title,
  place: onSite('work'),
  also: []
};

/** 뜨는 글은 `1-12 만료`처럼 날마다 달라, 이용권 상태의 이름을 제목으로 쓴다(ui-words). */
const PASS_ENDING: HelpSign = {
  slug: 'value-pass-ending',
  code: 'value.pass-ending',
  title: '만료 7일 전',
  place: { where: '사업장 이름 옆', screen: null },
  also: ['만료']
};

/** `확장 열기`의 마지막 단계도 이 글이 뜬 모습을 그린다. */
export const EATBID_SIGN_IN = fixedSign('eatbid.sign-in', PANEL);

export interface HelpSignGroup {
  readonly id: string;
  readonly title: string;
  readonly signs: readonly HelpSign[];
}

export const HELP_SIGN_GROUPS: readonly HelpSignGroup[] = [
  {
    id: 'values',
    title: '값이 안 나올 때',
    signs: [
      fixedSign('value.not-yet', AUCTION),
      fixedSign('value.not-offered', AUCTION, [NO_VALUE_WORD, FLOOR_88_NO_VALUE])
    ]
  },
  {
    id: 'accounts',
    title: '로그인',
    signs: [
      EATBID_SIGN_IN,
      fixedSign('eat.sign-in', PANEL),
      fixedSign('eat.open-detail', PANEL),
      fixedSign('eatbid.forbidden', PANEL),
      fixedSign('eatbid.setup', PANEL)
    ]
  },
  {
    id: 'businesses',
    title: '사업장',
    signs: [
      fixedSign('business.unregistered', PANEL),
      fixedSign('business.checking', PANEL),
      CHECKING_SOME,
      fixedSign('business.other-owner', PANEL),
      fixedSign('firm.unobserved', onSite('account'))
    ]
  },
  {
    id: 'passes',
    title: '이용권',
    signs: [
      fixedSign('value.pass-waiting', PANEL),
      PASS_ENDING,
      fixedSign('value.pass-ended', PANEL)
    ]
  }
];

export const HELP_SIGNS: readonly HelpSign[] = HELP_SIGN_GROUPS.flatMap(({ signs }) => signs);

export function helpSign(slug: string): HelpSign | undefined {
  return HELP_SIGNS.find((sign) => sign.slug === slug);
}

/** `이용권 없음`은 이용권을 처음 받는 차례(`이용권 입금하기`)가 곧 답이다. 답을 여기 두지 않고, 그 글에는 뜬 모습도 그리지 않는다. */
const ANSWERED_BY_GUIDE = 'value-pass-waiting' satisfies HelpAnchor;

/** 글 위에 뜬 모습을 그릴 글이다. */
export function signToDraw(slug: string): HelpSign | undefined {
  return slug === ANSWERED_BY_GUIDE ? undefined : helpSign(slug);
}

/** 뜬 글과 뜨는 자리를 한 행으로 세울 값이다. */
export function signRow({ slug, title, place }: HelpSign): HelpRow {
  return { title, note: place.where, href: buildHelpArticleRoute(slug) };
}

/** 첫 화면에서 바로 고르는 글이다. 처음 쓰는 사람이 먼저 만나는 차례로 둔다. */
const FIRST: readonly HelpAnchor[] = [
  'value-not-yet',
  'value-not-offered',
  'eatbid-sign-in',
  'eat-sign-in',
  'business-unregistered',
  'value-pass-ended'
];
export const FIRST_SIGNS: readonly HelpSign[] = FIRST.flatMap((slug) => helpSign(slug) ?? []);

type Answer = Pick<HelpArticle, 'lead' | 'todo' | 'facts' | 'words'>;
const ANSWERS: Readonly<Record<Exclude<HelpAnchor, typeof ANSWERED_BY_GUIDE>, Answer>> = {
  'value-not-yet': {
    lead: '이 공고는 아직 계산이 끝나지 않았어요.',
    facts: [
      '계산이 끝나면 같은 자리에 값이 나와요. 공고 상세를 다시 열면 새로 불러와요.',
      '계산한 뒤에 값을 드리지 않는 공고로 바뀔 수도 있어요.',
      '마감이 지난 공고에는 값이 나오지 않아요.'
    ],
    words: 'eatbid 추천값이 안 나와요 안 보여요 안 떠요 없어요'
  },
  'value-not-offered': {
    lead: '계약한 지역의 공고가 아니거나, 값을 드리지 않는 조건의 공고예요.',
    facts: [
      '값은 계약한 지역의 공고에만 나와요.',
      '계약한 지역이라도 하한율이 90%가 아닌 공고에는 값이 나오지 않아요.',
      '참여할 업체가 적어 보이는 공고에도 값이 없을 수 있어요.',
      '넣으려면 eaT에서 금액을 직접 적어요.'
    ],
    words: 'eatbid 추천값이 안 나와요 안 보여요 안 떠요 없어요'
  },
  'eatbid-sign-in': {
    lead: 'eaT 공고 옆에서 eatbid를 처음 열면 나와요.',
    todo: [
      '**eatbid 로그인**을 눌러요.',
      '사업장을 등록한 Google 계정으로 로그인해요.',
      'eaT 공고 상세 화면으로 돌아와요. 닫혀 있으면 **eatbid 열기**를 눌러요.'
    ],
    words: '로그인이 안 돼요'
  },
  'eat-sign-in': {
    lead: 'eaT에 로그인하지 않았거나 로그인이 풀렸을 때 나와요.',
    todo: [
      '같은 크롬 창에서 eaT에 로그인해요.',
      '넣을 공고의 상세 화면을 열어요.',
      '닫혀 있으면 **eatbid 열기**를 눌러요.'
    ],
    words: 'eaT 로그인 로그인이 안 돼요'
  },
  'eat-open-detail': {
    lead: '공고 상세가 아닌 eaT 화면을 보고 있을 때 나와요.',
    todo: [
      'eaT 공고 목록에서 넣을 공고를 눌러요.',
      '상세 화면이 열리면 eatbid가 그 공고의 값을 보여 줘요.'
    ]
  },
  'eatbid-forbidden': {
    lead: '사업장을 등록한 계정과 다른 Google 계정으로 로그인했을 때 나와요.',
    todo: [
      'eatbid 확장 아래쪽에서 로그인한 계정의 메일 주소를 확인해요.',
      '**사이트에서 로그아웃**을 누르면 사이트가 열려요.',
      '사이트 오른쪽 위 계정 메뉴에서 **로그아웃**을 눌러요.',
      '사업장을 등록한 Google 계정으로 다시 로그인해요.'
    ]
  },
  'eatbid-setup': {
    lead: '로그인은 했지만 등록한 사업장이 아직 없으면 나와요.',
    todo: [
      '**사이트에서 처음 설정**을 눌러요.',
      '사이트에서 **시작하기**를 누르고 사업자번호를 등록해요.',
      'eaT 공고 상세 화면으로 돌아와요.'
    ]
  },
  'business-unregistered': {
    lead: '지금 eaT에 로그인한 사업자번호가 eatbid 계정에 없어요.',
    todo: [
      '**사이트에서 사업장 등록**을 눌러요.',
      '그 사업자번호를 적고 **사업장 추가**를 눌러요.',
      'eaT 공고 상세 화면으로 돌아와요.'
    ]
  },
  'business-checking': {
    lead: '담당자가 이 사업장을 확인하고 있어요.',
    facts: [
      '확인이 끝나면 담당자가 전화로 알려 드려요. **내 계정**에 연락받을 번호를 남겨 주세요.',
      '이용권이 있으면 그 뒤로 계약한 지역의 공고에 이 사업장 값이 나와요.'
    ]
  },
  'business-checking-some': {
    lead: '사업장 가운데 일부를 담당자가 확인하고 있어요.',
    facts: [
      '**넣을 공고** 화면 위쪽에 이름이 적힌 사업장만 확인 중이에요. 다른 사업장은 그대로 쓰면 돼요.',
      '확인이 끝나면 담당자가 전화로 알려 드려요. **내 계정**에 연락받을 번호를 남겨 주세요.'
    ]
  },
  'business-other-owner': {
    lead: '같은 사업자번호를 다른 eatbid 계정이 먼저 등록했어요.',
    facts: ['가족이나 직원의 계정으로 등록했는지 확인해요.', '맞으면 그 계정으로 로그인해서 써요.']
  },
  'firm-unobserved': {
    lead: 'eaT 개찰 결과에서 이 사업자번호를 아직 찾지 못했어요.',
    facts: [
      '번호가 틀렸으면 **번호 다시 넣기**를 눌러 맞는 번호로 다시 등록해요.',
      '번호가 맞으면 그대로 두면 돼요. 이 번호로 투찰한 공고가 개찰되면 성적이 나와요.'
    ],
    words: '번호 바꾸기'
  },
  'value-pass-ending': {
    lead: '이용권 만료일까지 7일이 남으면 사업장 이름 옆에 만료일이 나와요.',
    facts: ['만료일까지는 지금처럼 쓸 수 있어요.', '계속 쓰려면 [이용권 연장하기](extend)를 봐요.']
  },
  'value-pass-ended': {
    lead: '이용 기간이 끝나 값이 나오지 않아요.',
    todo: [
      '**내 계정**의 **로그인과 연락처** 칸에서 연락받을 번호를 확인해요. 번호가 없거나 바뀌었으면 칸을 누르고 새 번호를 적은 뒤 아래 단추를 눌러요.',
      '담당자가 그 번호로 전화해 입금 방법을 알려 드려요.',
      '안내받은 계좌로 입금해요. 입금이 확인되면 이용권이 다시 발급돼요.'
    ],
    words: '다시 시작하기 입금 연장 기간 끝'
  }
};

export const SIGN_ARTICLES: readonly HelpArticle[] = HELP_SIGNS.flatMap(({ slug, title }) =>
  slug === ANSWERED_BY_GUIDE ? [] : [{ slug, title, ...ANSWERS[slug] }]
);
