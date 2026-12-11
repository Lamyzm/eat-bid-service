/**
 * @module 책임: 공개 도움말 `/help`의 묶음·글·단계 글을 소유한다. 글 id는 상태 사전의 표지 anchor(`HelpAnchor`)와 표지 아닌 글 anchor
 * (`HELP_GUIDE_ANCHORS`)를 그대로 쓴다 — web 표지와 확장 패널, 확장 첫 설치 탭이 같은 이름으로 이 글에 닿아야 해서다(ADR 0096 결정 3).
 *
 * 글 목록과 묶음 순서는 onboarding plan §6.2가 소유한다. 단계 글의 `**…**`는 화면에 보이는 단추·표지 이름이고 굵게 그린다.
 */
import {
  CUSTOMER_STATES,
  HELP_GUIDE_ANCHORS,
  type HelpAnchor,
  type HelpGuideAnchor
} from '@eatbid/state-words';

/** 표지 글이 아닌, 이 화면이 이름을 정하는 글이다. 바깥에서 이 주소로 오지 않으므로 이 파일 안에서만 쓴다. */
type LocalArticleId = 'sign-in-and-register' | 'other-account' | 'extend' | 'cancel' | 'practice';

export type HelpArticleId = HelpAnchor | HelpGuideAnchor | LocalArticleId;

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

export interface HelpGroup {
  readonly id: 'start' | 'value' | 'pass' | 'practice-group';
  readonly title: string;
  readonly articles: readonly HelpArticle[];
}

function article(
  id: HelpArticleId,
  title: string,
  steps: readonly string[],
  contact = true
): HelpArticle {
  return { id, title, steps, contact };
}

/**
 * 제목이 사실에 따라 바뀌는 표지(`12-15 만료`, `사업장 2곳은 확인 중이에요`)는 상태 사전의 글을 쓸 수 없어 이 화면이 고정 제목을 정한다
 * (state-words §3.1 도움말 anchor). 나머지 표지 글의 제목은 사전에서 읽어 표지와 글 제목이 어긋나지 않게 한다.
 */
function stateTitle(
  code:
    | 'value.not-yet'
    | 'value.not-offered'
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

export const HELP_GROUPS: readonly HelpGroup[] = [
  {
    id: 'start',
    title: '시작하기',
    articles: [
      article('sign-in-and-register', '로그인과 사업장 등록', [
        '오른쪽 위 **로그인**을 누르고 Google 계정으로 들어가요.',
        '처음이면 약관에 동의하고 계정을 만들어요.',
        '사업자등록번호를 넣고 **등록**을 눌러요. 연락받을 번호도 함께 남길 수 있어요.',
        '사업장이 여럿이면 번호마다 하나씩 등록해요.'
      ]),
      // `이용권 없음` 표지가 이 글로 온다. 이용권을 처음 받는 길이 곧 이 글이라 같은 내용을 두 글로 가르지 않는다(#706).
      article('value-pass-waiting', '이용권과 입금', [
        '사업장을 등록하고 연락받을 번호를 남겨요.',
        '남긴 번호로 입금 안내 전화가 와요. 먼저 받고 싶으면 문의 번호로 전화해요.',
        '안내받은 계좌로 입금하면 이용권이 발급돼요.',
        '이용권이 생기면 eaT 공고 상세의 확장 패널에 eatbid 값이 떠요.'
      ]),
      article(HELP_GUIDE_ANCHORS.install, '확장 추가하기', [
        '투찰하는 PC에서, 평소 쓰는 크롬 프로필로 크롬 웹 스토어의 eatbid 확장을 열어요.',
        '**Chrome에 추가**를 눌러요.',
        '확인 창에서 **확장 프로그램 추가**를 눌러요.',
        '주소창 오른쪽의 퍼즐 모양 단추를 누르고 eatbid 옆 핀을 눌러 고정해요.',
        '엣지에서는 처음에 **다른 스토어의 확장 허용**을 한 번 더 눌러요.'
      ]),
      article(HELP_GUIDE_ANCHORS.openPanel, '확장 열기', [
        'eaT에 로그인해요.',
        '투찰할 공고의 상세 화면을 열어요.',
        '주소창 오른쪽의 eatbid 아이콘을 눌러 패널을 열어요.',
        '패널에 **eatbid 로그인이 필요해요**가 뜨면 **eatbid 로그인**을 눌러 들어가요.'
      ]),
      article('other-account', '다른 Google 계정으로 들어갔을 때', [
        '확장 패널 위쪽에서 로그인한 메일을 봐요.',
        '사이트 오른쪽 위 계정 메뉴에서 **로그아웃**을 눌러요.',
        '사업장을 등록한 Google 계정으로 다시 로그인해요.'
      ])
    ]
  },
  {
    id: 'value',
    title: '값이 안 뜰 때',
    articles: [
      article(
        'value-not-yet',
        stateTitle('value.not-yet'),
        [
          '값을 내는 공고인데 아직 계산이 끝나지 않았어요.',
          '계산이 끝나면 같은 공고 상세의 패널에 값이 떠요.',
          '공고 상세를 다시 열면 패널이 값을 새로 불러와요.'
        ],
        false
      ),
      article('value-not-offered', stateTitle('value.not-offered'), [
        '패널에 적힌 하한율을 봐요.',
        '하한율 88% 공고에는 eatbid 값을 내지 않아요.',
        '이런 공고는 eaT에서 금액을 직접 정해 넣어요.'
      ]),
      article('business-checking', stateTitle('business.checking'), [
        '운영자가 이 사업장의 투찰 지역과 eaT 업체를 확인하고 있어요.',
        '확인이 끝나면 담당자가 남긴 번호로 연락드려요.',
        '그 뒤에는 같은 공고 상세에서 값이 떠요.'
      ]),
      article('business-checking-some', '일부 사업장은 확인 중이에요', [
        '패널에 이름이 적힌 사업장만 확인 중이에요. 다른 사업장 값은 그대로 떠요.',
        '확인이 끝나면 담당자가 남긴 번호로 연락드려요.',
        '그 뒤에는 그 사업장 값도 함께 떠요.'
      ]),
      article('business-other-owner', stateTitle('business.other-owner'), [
        '같은 사업자번호를 다른 eatbid 계정이 먼저 등록했어요.',
        '가족이나 직원 계정으로 등록했는지 확인해요. 그 계정으로 로그인하면 값이 떠요.',
        '지금 계정으로 받아야 하면 문의 번호로 전화해요.'
      ]),
      article('business-unregistered', stateTitle('business.unregistered'), [
        'eaT에 로그인한 사업자번호가 eatbid 계정에 없어요.',
        '패널의 **사이트에서 사업장 등록**을 눌러 그 번호를 등록해요.',
        'eaT 공고 상세로 돌아와 패널을 다시 열어요.'
      ]),
      article('firm-unobserved', stateTitle('firm.unobserved'), [
        'eaT 개찰 명단에서 이 사업자번호를 아직 찾지 못했어요.',
        '번호가 틀렸으면 **번호 다시 넣기**를 눌러 고쳐요.',
        '번호가 맞으면 문의 번호로 전화해요.'
      ]),
      article('eatbid-sign-in', stateTitle('eatbid.sign-in'), [
        '패널의 **eatbid 로그인**을 눌러요.',
        '사업장을 등록한 Google 계정으로 들어가요.',
        'eaT 공고 상세로 돌아와 패널을 다시 열어요.'
      ]),
      article('eatbid-setup', stateTitle('eatbid.setup'), [
        '패널의 **사이트에서 처음 설정**을 눌러요.',
        '약관에 동의하고 사업자등록번호를 등록해요.',
        'eaT 공고 상세로 돌아와 패널을 다시 열어요.'
      ]),
      article('eatbid-forbidden', stateTitle('eatbid.forbidden'), [
        '패널 위쪽에서 로그인한 메일을 봐요.',
        '**사이트에서 로그아웃**을 눌러요.',
        '사업장을 등록한 Google 계정으로 다시 로그인해요.'
      ]),
      article('eat-sign-in', stateTitle('eat.sign-in'), [
        '같은 크롬 창에서 eaT에 로그인해요.',
        '투찰할 공고의 상세 화면을 열어요.',
        'eatbid 아이콘을 눌러 패널을 다시 열어요.'
      ]),
      article('eat-open-detail', stateTitle('eat.open-detail'), [
        'eaT 공고 목록에서 투찰할 공고를 눌러요.',
        '공고 상세 화면이 열리면 패널에 값이 떠요.',
        '패널이 닫혀 있으면 eatbid 아이콘을 눌러 열어요.'
      ])
    ]
  },
  {
    id: 'pass',
    title: '이용권',
    articles: [
      article('extend', '연장', [
        '문의 번호로 전화해 연장을 말해요.',
        '안내받은 계좌로 입금해요.',
        '입금을 확인하면 만료일이 늘어나요.'
      ]),
      article('cancel', '해지', [
        '문의 번호로 전화해 해지를 말해요.',
        '운영자와 해지일을 정해요.',
        '해지일부터는 값이 뜨지 않아요.'
      ]),
      // `12-15 만료` 칩이 이 글로 온다. 칩 글은 날짜가 바뀌므로 ui-words의 이용권 상태 이름 `만료 7일 전`을 제목으로 둔다.
      article('value-pass-ending', '만료 7일 전', [
        '만료일 7일 전부터 값 아래에 **12-15 만료** 같은 칩이 붙어요.',
        '만료일까지는 값이 그대로 떠요.',
        '이어 쓰려면 **연장 문의** 번호로 전화해요.'
      ]),
      // `이용권 만료` 표지가 이 글로 온다. 만료 뒤 다시 받는 길이 곧 이 글이라 같은 내용을 두 글로 가르지 않는다(#706).
      article('value-pass-ended', '다시 시작하기', [
        '만료일이 지나면 패널에 **이용권 만료**가 떠요.',
        '문의 번호로 전화하면 입금을 안내해요.',
        '입금하면 이용권이 다시 발급되고 값이 떠요.'
      ])
    ]
  },
  {
    id: 'practice-group',
    title: '연습',
    articles: [
      article('practice', '연습 화면 열기', [
        '주소창 오른쪽의 eatbid 아이콘을 마우스 오른쪽 단추로 눌러요.',
        '메뉴에서 **연습 화면**을 눌러요.',
        '새 탭의 연습용 eaT 공고에서 패널을 열고 눌러 봐요. 인터넷과 로그인 없이 돼요.'
      ])
    ]
  }
];
