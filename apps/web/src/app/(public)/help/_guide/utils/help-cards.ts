/**
 * @module 책임: 도움말 글을 찾는 길 셋 — 패널 표지 카드 묶음, 시작하기 순서, 그 밖의 글 — 과 글마다 머리 위 작은 글(어느 길의 글인가)을
 * 소유한다(B안 '패널 표지로 찾기', PDR-0017 결정 7, #1145).
 *
 * 카드에 적는 표지 글은 상태 사전(`CUSTOMER_STATES`)에서 읽는다. 사장님이 패널에서 본 글자와 카드의 글자가 한 글자라도 다르면 카드를
 * 찾지 못하므로 사본을 두지 않는다. 어디에 뜨는지(`where`)만 이 화면이 정한다.
 */
import { Temporal } from '@eatbid/domain';
import {
  CUSTOMER_STATES,
  customerStateCopy,
  HELP_GUIDE_ANCHORS,
  type HelpAnchor,
  type StateTone
} from '@eatbid/state-words';

import type { HelpArticleId } from './help-guide';

export interface HelpCard {
  /** 표지의 도움말 anchor이자 글 id다. 확장이 `/help#<id>`로 연다. */
  readonly id: HelpAnchor;
  /** 패널(또는 웹 칸)에 보이는 표지 글 그대로다. */
  readonly sign: string;
  readonly tone: StateTone;
  /** `패널에 떠요`처럼 그 표지가 뜨는 자리를 말하는 한 문장이다. */
  readonly where: string;
}

export interface HelpCardGroup {
  readonly title: string;
  readonly cards: readonly HelpCard[];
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

/** 패널 판의 제목이 곧 표지다(확장 `stateCard`가 `title`을 그린다). */
function card(code: FixedTitleCode, where: string): HelpCard {
  const state = CUSTOMER_STATES[code];
  const title = state.title;
  if (typeof title !== 'string' || state.help === undefined) {
    throw new Error(`상태 사전 ${code}는 고정 제목과 도움말 anchor가 있어야 카드가 된다`);
  }
  return { id: state.help, sign: title, tone: state.tone, where };
}

/**
 * 글이 사실에 따라 바뀌는 표지 둘은 보기 사실로 사전 글을 만든다. 날짜·곳 수는 표지 모양을 보이려는 보기일 뿐이고, 글 자체는 사전이 만든다.
 * 만료 표지는 패널이 값 아래에 칩(`label`)으로 그리므로 칩 글을 쓴다.
 */
const EXAMPLE_TODAY = Temporal.PlainDate.from('2026-12-08');
const EXAMPLE_EXPIRES_ON = Temporal.PlainDate.from('2026-12-15');

function passEndingCard(): HelpCard {
  const copy = customerStateCopy('value.pass-ending', {
    expiresOn: EXAMPLE_EXPIRES_ON,
    today: EXAMPLE_TODAY
  });
  return {
    id: 'value-pass-ending',
    sign: copy.label ?? copy.title,
    tone: CUSTOMER_STATES['value.pass-ending'].tone,
    where: '값 아래에 떠요'
  };
}

function checkingSomeCard(): HelpCard {
  const copy = customerStateCopy('business.checking-some', { businesses: ['보기', '보기'] });
  return {
    id: 'business-checking-some',
    sign: copy.title,
    tone: CUSTOMER_STATES['business.checking-some'].tone,
    where: '넣을 공고 화면에 떠요'
  };
}

export const HELP_CARD_GROUPS: readonly HelpCardGroup[] = [
  {
    title: '값이 안 뜰 때',
    cards: [
      card('value.not-yet', '공고 상세 화면에 떠요'),
      card('value.not-offered', '공고 상세 화면에 떠요'),
      card('value.area-unset', '넣을 공고 화면에 떠요')
    ]
  },
  {
    title: '로그인·계정',
    cards: [
      card('eatbid.sign-in', '패널에 떠요'),
      card('eat.sign-in', '패널에 떠요'),
      card('eat.open-detail', '패널에 떠요'),
      card('eatbid.forbidden', '패널에 떠요'),
      card('eatbid.setup', '패널에 떠요')
    ]
  },
  {
    title: '사업장',
    cards: [
      card('business.unregistered', '패널에 떠요'),
      card('business.checking', '패널과 넣을 공고 화면에 떠요'),
      checkingSomeCard(),
      card('business.other-owner', '패널에 떠요'),
      card('firm.unobserved', '내 계정 화면에 떠요')
    ]
  },
  {
    title: '이용권',
    cards: [
      card('value.pass-waiting', '패널과 내 계정 화면에 떠요'),
      passEndingCard(),
      card('value.pass-ended', '패널에 떠요')
    ]
  }
];

/** 처음 쓰는 사람이 차례로 읽는 글이다. `이용권 없음` 표지의 글(`이용권과 입금`)이 둘째 단계를 겸한다(#706). */
export const HELP_START_STEPS: readonly HelpArticleId[] = [
  'sign-in-and-register',
  'value-pass-waiting',
  HELP_GUIDE_ANCHORS.install,
  HELP_GUIDE_ANCHORS.openPanel
];

/** 시작하기 순서 전체를 보이는 자리의 id다. 준비 순서 블록 끝의 `도움말` 링크가 간다. */
export const HELP_START_ID = HELP_GUIDE_ANCHORS.start;

/** 표지도 시작하기 단계도 아닌 글이다. 카드 아래 짧은 목록으로 둔다. */
export const HELP_OTHER_ARTICLES: readonly HelpArticleId[] = ['other-account', 'extend', 'cancel'];

/** 주소에 고른 글이 없을 때 여는 글이다. 사장님이 도움말을 여는 때는 대개 값 대신 다른 글이 떴을 때라 맨 앞 카드를 연다. */
export const HELP_DEFAULT_ID: HelpArticleId = 'value-not-yet';

/** 글 머리 위 작은 글이다. 시작하기 단계면 몇째 단계인지, 표지 글이면 묶음 이름, 그 밖의 글이면 없다. */
export function helpArticleSection(id: HelpArticleId): string | null {
  const step = HELP_START_STEPS.indexOf(id);
  if (step >= 0) return `시작하기 ${step + 1}단계`;
  return (
    HELP_CARD_GROUPS.find((group) => group.cards.some((item) => item.id === id))?.title ?? null
  );
}

/** 시작하기 단계 글의 다음 글이다. 마지막 단계와 단계 밖 글은 없다. */
export function helpNextStep(id: HelpArticleId): HelpArticleId | null {
  const step = HELP_START_STEPS.indexOf(id);
  if (step < 0) return null;
  return HELP_START_STEPS[step + 1] ?? null;
}
