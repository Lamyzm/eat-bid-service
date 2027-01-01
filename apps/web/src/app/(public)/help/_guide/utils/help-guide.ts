/**
 * @module 책임: 공개 도움말 `/help`의 글(제목·단계 글·문의 줄 여부)과, 문의 번호가 정해지기 전에 대신 보일 단계 글을 소유한다. 글 id는 상태 사전의 표지 anchor(`HelpAnchor`)와 표지 아닌
 * 글 anchor(`HELP_GUIDE_ANCHORS`)를 그대로 쓴다 — web 표지와 확장 패널, 확장 첫 설치 탭이 같은 이름으로 이 글에 닿아야 해서다(ADR 0096 결정 3).
 *
 * 글을 어떤 묶음에서 찾게 하는지는 `help-groups.ts`가 소유한다(#1596). 확장 설치는 글이 아니라 사진으로 넘기는 화면이라 `install-steps`가 단계 글을 갖는다. 단계 글의 `**…**`는 화면에 보이는 단추·표지 이름이라 굵게 그리고,
 * `[글](열쇠)`는 `HelpLinkKey`의 바깥 주소로 가는 링크다. 주소 자체는 화면 쪽이 `external-urls`에서 읽는다.
 *
 * `연습` 묶음은 아직 두지 않는다. 배포본 확장의 연습 화면에서 패널이 값을 읽는지 확인되지 않아 단계 글을 사실로 쓸 수 없다.
 */
import {
  CUSTOMER_STATES,
  HELP_GUIDE_ANCHORS,
  type HelpAnchor,
  type HelpGuideAnchor
} from '@eatbid/state-words';

/** 표지 글이 아닌, 이 화면이 이름을 정하는 글이다. 바깥에서 이 주소로 오지 않으므로 이 파일 안에서만 쓴다. */
type LocalArticleId = 'sign-in-and-register' | 'other-account' | 'extend' | 'cancel';

/** 단계 글 안 링크가 가리킬 수 있는 바깥 주소의 이름이다. */
export type HelpLinkKey = 'eat';

export type HelpArticleId =
  | HelpAnchor
  | Exclude<HelpGuideAnchor, 'start' | 'install'>
  | LocalArticleId;

export interface HelpArticle {
  readonly id: HelpArticleId;
  /** 질문이 아닌 이름이거나 표지 글 그대로다(onboarding spec §1.4). */
  readonly title: string;
  /** 해요체 번호 단계다. */
  readonly steps: readonly string[];
  /**
   * 글 맨 아래 문의 줄을 그릴지다. `아직 계산 전이에요`만 그리지 않는다 — 다시 볼 시각의 원천이 없어 전화로도 더 알려 줄 것이 없고,
   * 아침마다 전화를 부르지 않게 하려는 것이다(state-words §3.1).
   */
  readonly contact: boolean;
}

interface HelpArticleSource extends HelpArticle {
  /** 문의 번호가 없을 때의 단계다. 걸 수 없는 번호로 전화하라고 하면 할 일이 끊기므로 그때 할 수 있는 일을 적는다. */
  readonly stepsWithoutPhone?: readonly string[];
}

function article(
  id: HelpArticleId,
  title: string,
  steps: readonly string[],
  more: { readonly contact?: boolean; readonly withoutPhone?: readonly string[] } = {}
): HelpArticleSource {
  return { id, title, steps, contact: more.contact ?? true, stepsWithoutPhone: more.withoutPhone };
}

/**
 * 제목이 사실에 따라 바뀌는 표지(`12-15 만료`, `사업장 2곳은 확인 중이에요`)는 상태 사전의 글을 쓸 수 없어 이 화면이 고정 제목을 정한다
 * (state-words §3.1 도움말 anchor). 나머지 표지 글의 제목은 사전에서 읽어 표지와 글 제목이 어긋나지 않게 한다.
 */
function stateTitle(
  code:
    | 'value.not-yet'
    | 'value.not-offered'
    | 'value.area-unset'
    | 'business.checking'
    | 'business.other-owner'
    | 'business.unregistered'
    | 'firm.unobserved'
    | 'eatbid.sign-in'
    | 'eatbid.setup'
    | 'eatbid.forbidden'
    | 'eat.sign-in'
    | 'eat.open-detail'
): string {
  const title = CUSTOMER_STATES[code].title;
  if (typeof title !== 'string') {
    throw new Error(`상태 사전 ${code}의 제목이 사실에 따라 바뀌어 도움말 제목으로 쓸 수 없다`);
  }
  return title;
}

const START_ARTICLES: readonly HelpArticleSource[] = [
  article('sign-in-and-register', '로그인과 사업장 등록', [
    '오른쪽 위 **로그인**을 누르고 Google 계정으로 로그인해요.',
    '처음이면 **시작하기**를 눌러 계정을 만들어요.',
    '사업자등록번호를 입력하고 **사업장 추가**를 눌러요. **로그인과 연락처** 칸을 누르고 **번호 적기**에서 연락받을 번호를 남길 수 있어요.',
    '사업장이 여럿이면 번호마다 하나씩 등록해요.'
  ]),
  // `이용권 없음` 표지가 이 글로 온다. 이용권을 처음 받는 길이 곧 이 글이라 같은 내용을 두 글로 가르지 않는다(#706).
  article(
    'value-pass-waiting',
    '이용권과 입금',
    [
      '**내 계정**에서 사업장을 등록하고 연락받을 번호를 남겨요.',
      '남겨 주신 번호로 입금 안내 전화가 와요. 먼저 안내받고 싶으면 문의 번호로 전화해요.',
      '안내받은 계좌로 입금하면 이용권이 발급돼요.',
      '이용권이 생기면 eaT 상세 화면 옆 패널에 값이 떠요. 값을 드리지 않는 공고도 있어요.'
    ],
    {
      withoutPhone: [
        '**내 계정**에서 사업장을 등록하고 연락받을 번호를 남겨요.',
        '남겨 주신 번호로 입금 안내 전화가 와요.',
        '안내받은 계좌로 입금하면 이용권이 발급돼요.',
        '이용권이 생기면 eaT 상세 화면 옆 패널에 값이 떠요. 값을 드리지 않는 공고도 있어요.'
      ]
    }
  ),
  article(HELP_GUIDE_ANCHORS.openPanel, '확장 열기', [
    'eatbid 아이콘이 주소창 옆에 없으면 **확장 프로그램** 아이콘(퍼즐 모양)을 누르고 eatbid 옆 압정을 눌러요. 압정이 없으면 점 세 개를 누른 다음 **툴바에 고정**을 눌러요.',
    '[eaT](eat)에 로그인하고 투찰할 공고의 상세 화면을 열어요.',
    '주소창 오른쪽의 eatbid 아이콘을 눌러 패널을 열어요.',
    '패널에 **eatbid 로그인**이 보이면 눌러서 로그인해요.'
  ]),
  article('other-account', '다른 Google 계정으로 들어갔을 때', [
    '확장 패널 아래쪽에서 로그인한 계정의 메일 주소를 확인해요.',
    '사이트 오른쪽 위 계정 메뉴에서 **로그아웃**을 눌러요.',
    '사업장을 등록한 Google 계정으로 다시 로그인해요.'
  ])
];

const VALUE_ARTICLES: readonly HelpArticleSource[] = [
  article(
    'value-not-yet',
    stateTitle('value.not-yet'),
    [
      '이 공고는 아직 계산이 끝나지 않았어요.',
      '계산이 끝나면 같은 공고 상세의 패널에 값이 뜨거나 값을 드리지 않는다는 표시가 떠요.',
      '마감이 지난 공고에는 값이 뜨지 않아요.',
      '공고 상세를 다시 열면 패널이 값을 새로 불러와요.'
    ],
    { contact: false }
  ),
  // 값을 내지 않는 까닭은 하한율이나 참여 업체 수가 계산 규칙 밖이거나, 규칙 자리보다 뒤에 등록한 사업장인 경우다(decide-business-value).
  // 하한율 88%는 전국 규칙으로 값을 내므로 하한율 하나로 말하지 않는다.
  article('value-not-offered', stateTitle('value.not-offered'), [
    '하한율이나 참여 업체 수가 eatbid가 계산하는 범위 밖일 수 있어요.',
    '공고 하나에 값을 드리는 사업장 수는 정해져 있어요. 그래서 뒤에 등록한 사업장은 값을 받지 못할 수 있어요.',
    '이런 공고는 eaT에서 금액을 직접 정해 넣어요.'
  ]),
  // 넣을 공고에서 넣을 지역을 아직 정하지 않은 사업장 표지(`지역 미정`)다. 넣을 지역은 지난 투찰에서 오고, 투찰 기록이 없으면 운영자가 정한다(#419·#502).
  article('value-area-unset', stateTitle('value.area-unset'), [
    '**넣을 공고** 화면에서 이름 옆에 **지역 미정**이라고 붙은 사업장은 넣을 지역이 아직 정해지지 않은 곳이에요.',
    '지난 투찰 기록이 없는 사업장은 넣을 지역을 담당자가 정해요. 정해지면 연락드려요.',
    '지역이 정해지면 그 사업장의 값 칸에 값이 나와요.'
  ]),
  article('business-checking', stateTitle('business.checking'), [
    '담당자가 이 사업장을 확인하고 있어요.',
    '확인이 끝나면 담당자가 연락드려요. 번호를 남기셨으면 그 번호로 전화드려요.',
    '이용권이 있으면 그 뒤로 **넣을 공고** 화면의 값을 드리는 공고에 그 사업장 값이 떠요.'
  ]),
  article('business-checking-some', '일부 사업장은 확인 중이에요', [
    '**넣을 공고** 화면 위에 이름이 적힌 사업장만 확인 중이에요. 다른 사업장은 그대로 써요.',
    '확인이 끝나면 담당자가 연락드려요. 번호를 남기셨으면 그 번호로 전화드려요.',
    '이용권이 있으면 그 뒤로 값을 드리는 공고에 그 사업장 값도 함께 떠요.'
  ]),
  article(
    'business-other-owner',
    stateTitle('business.other-owner'),
    [
      '같은 사업자번호를 다른 eatbid 계정이 등록했어요.',
      '가족이나 직원 계정으로 등록했는지 확인해요. 맞으면 그 계정으로 로그인해서 써요.',
      '지금 계정으로 쓰려면 문의 번호로 전화해요.'
    ],
    {
      withoutPhone: [
        '같은 사업자번호를 다른 eatbid 계정이 등록했어요.',
        '가족이나 직원 계정으로 등록했는지 확인해요. 맞으면 그 계정으로 로그인해서 써요.'
      ]
    }
  ),
  article('business-unregistered', stateTitle('business.unregistered'), [
    'eaT에 로그인한 사업자번호가 eatbid 계정에 없어요.',
    '패널의 **사이트에서 사업장 등록**을 눌러 그 번호를 등록해요.',
    'eaT 공고 상세로 돌아와요. 패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
  ]),
  article(
    'firm-unobserved',
    stateTitle('firm.unobserved'),
    [
      'eaT 개찰 명단에서 이 사업자번호를 아직 찾지 못했어요.',
      '번호가 틀렸으면 **번호 다시 넣기**를 눌러 맞는 번호로 다시 등록해요.',
      '사업자번호가 맞으면 문의 번호로 전화해요.'
    ],
    {
      withoutPhone: [
        'eaT 개찰 명단에서 이 사업자번호를 아직 찾지 못했어요.',
        '번호가 틀렸으면 **번호 다시 넣기**를 눌러 맞는 번호로 다시 등록해요.',
        '사업자번호가 맞으면 따로 할 일은 없어요. 이 번호로 투찰한 공고가 개찰되면 성적이 나와요.'
      ]
    }
  ),
  article('eatbid-sign-in', stateTitle('eatbid.sign-in'), [
    '패널의 **eatbid 로그인**을 눌러요.',
    '사업장을 등록한 Google 계정으로 로그인해요.',
    'eaT 공고 상세로 돌아와요. 패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
  ]),
  article('eatbid-setup', stateTitle('eatbid.setup'), [
    '패널의 **사이트에서 처음 설정**을 눌러요.',
    '사이트에서 **시작하기**를 누르고 사업자번호를 등록해요.',
    'eaT 공고 상세로 돌아와요. 패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
  ]),
  article('eatbid-forbidden', stateTitle('eatbid.forbidden'), [
    '패널 아래쪽에서 로그인한 계정의 메일 주소를 확인해요.',
    '**사이트에서 로그아웃**을 눌러 사이트를 열어요.',
    '사이트 오른쪽 위 계정 메뉴에서 **로그아웃**을 눌러요.',
    '사업장을 등록한 Google 계정으로 다시 로그인해요.'
  ]),
  article('eat-sign-in', stateTitle('eat.sign-in'), [
    '같은 크롬 창에서 eaT에 로그인해요.',
    '투찰할 공고의 상세 화면을 열어요.',
    '패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
  ]),
  article('eat-open-detail', stateTitle('eat.open-detail'), [
    'eaT 공고 목록에서 투찰할 공고를 눌러요.',
    '공고 상세 화면이 열리면 패널이 그 공고를 읽어요.',
    '패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
  ])
];

const PASS_ARTICLES: readonly HelpArticleSource[] = [
  article(
    'extend',
    '연장',
    [
      '문의 번호로 전화해 연장을 요청해요.',
      '안내받은 계좌로 입금해요.',
      '입금이 확인되면 이용 기간이 연장돼요.'
    ],
    {
      withoutPhone: [
        '**내 계정**의 **로그인과 연락처**에 전화번호를 남기면 입금 방법을 전화로 알려 드려요.',
        '안내받은 계좌로 입금해요.',
        '입금이 확인되면 이용 기간이 연장돼요.'
      ]
    }
  ),
  article(
    'cancel',
    '해지',
    [
      '문의 번호로 전화해 해지를 요청해요.',
      '담당자와 해지 날짜를 정해요.',
      '정한 날짜부터는 값이 뜨지 않아요.'
    ],
    {
      withoutPhone: [
        '이용권은 자동으로 연장되지 않아요. 그만 쓰려면 연장하지 않으면 돼요.',
        '만료일까지는 지금처럼 써요.',
        '만료일이 지나면 값이 뜨지 않아요.'
      ]
    }
  ),
  // `12-15 만료` 칩이 이 글로 온다. 칩 글은 날짜가 바뀌므로 ui-words의 이용권 상태 이름 `만료 7일 전`을 제목으로 둔다.
  article(
    'value-pass-ending',
    '만료 7일 전',
    [
      '만료일 7일 전부터 사업장 이름 옆에 만료일이 표시돼요.',
      '만료일까지는 지금처럼 써요.',
      '계속 쓰려면 문의 번호로 전화해 연장을 요청해요.'
    ],
    {
      withoutPhone: [
        '만료일 7일 전부터 사업장 이름 옆에 만료일이 표시돼요.',
        '만료일까지는 지금처럼 써요.',
        '계속 쓰려면 **내 계정**의 **로그인과 연락처**에 전화번호를 남겨요. 입금 방법을 전화로 알려 드려요.'
      ]
    }
  ),
  // `이용권 만료` 표지가 이 글로 온다. 만료 뒤 다시 받는 길이 곧 이 글이라 같은 내용을 두 글로 가르지 않는다(#706).
  article(
    'value-pass-ended',
    '다시 시작하기',
    [
      '만료일이 지나면 패널에 **이용권 만료**가 떠요.',
      '문의 번호로 전화하면 입금 방법을 알려 드려요.',
      '입금하면 이용권이 다시 발급돼요.'
    ],
    {
      withoutPhone: [
        '만료일이 지나면 패널에 **이용권 만료**가 떠요.',
        '**내 계정**의 **이용권**에 전화번호를 남기면 입금 방법을 전화로 알려 드려요.',
        '입금하면 이용권이 다시 발급돼요.'
      ]
    }
  )
];

/** 이 화면의 모든 글이다. `contactPhone`이 `null`이면 전화하라는 단계를 그때 할 수 있는 일로 바꾼다. 순서는 `help-groups.ts`가 정한다. */
export function helpArticles(contactPhone: string | null): readonly HelpArticle[] {
  return [...START_ARTICLES, ...VALUE_ARTICLES, ...PASS_ARTICLES].map(
    ({ stepsWithoutPhone, ...item }) =>
      contactPhone === null && stepsWithoutPhone !== undefined
        ? { ...item, steps: stepsWithoutPhone }
        : item
  );
}
