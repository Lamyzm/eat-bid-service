/** @module 책임: `처음 시작하기` 묶음의 글을 소유한다(#1713). 단추 이름은 실제 로그인·내 계정·크롬 화면의 글자 그대로다. */
import type { HelpArticle } from './help-article';

/** 제 화면(`/help/install`)을 따로 가진 글이다. */
export const INSTALL_ARTICLE: HelpArticle = {
  slug: 'install',
  title: '크롬에 확장 설치하기',
  lead: 'eaT를 쓰는 PC에서 한 번만 하면 돼요. 설치하면 eaT 공고 옆에서 eatbid 추천을 볼 수 있어요.',
  words: '확장 설치 확장 추가하기 확장프로그램 다운로드 깔기 엣지',
  steps: [
    {
      id: 'store',
      title: '**Chrome에 추가**를 눌러요',
      text: '크롬 웹 스토어의 eatbid 화면에 있어요.',
      picture: 'store'
    },
    {
      id: 'confirm',
      title: '**확장 프로그램 추가**를 눌러요',
      text: '왼쪽 단추예요. 진한 파란색 단추를 누르면 설치가 취소돼요.',
      picture: 'confirm'
    },
    {
      id: 'puzzle',
      title: '퍼즐 모양 단추를 눌러요',
      text: '주소창 오른쪽에 있어요. 옆에 파란 e 단추가 이미 보이면 설치가 끝났으니 누르지 않아도 돼요.',
      picture: 'puzzle'
    },
    {
      id: 'pin',
      title: 'eatbid 옆 압정을 눌러요',
      text: '압정이 없으면 eatbid 옆 점 세 개를 누르고 **툴바에 고정**을 눌러요.',
      picture: 'pin'
    },
    {
      id: 'mark',
      title: '파란 e 단추를 확인해요',
      text: '주소창 오른쪽에 파란 e가 보이면 설치가 끝난 거예요. 안 보이면 퍼즐 모양 단추를 누르고 eatbid 옆 압정을 한 번 더 눌러요.',
      picture: 'mark'
    }
  ],
  extra: {
    id: 'edge',
    title: '엣지에서 설치할 때',
    lines: [
      '크롬 웹 스토어 위쪽의 **다른 스토어의 확장 허용**을 먼저 눌러요.',
      '**Chrome에 추가**를 누르고, 이어서 뜨는 창에서 **확장 추가**를 눌러요.',
      '그다음은 크롬과 같아요.'
    ]
  }
};

export const START_ARTICLES: readonly HelpArticle[] = [
  {
    slug: 'sign-in-and-register',
    title: '로그인하고 사업장 등록하기',
    lead: 'Google 계정으로 로그인하고 사업자번호를 적으면 돼요. 휴대폰에서도 할 수 있어요.',
    words:
      '가입 구글 사업자번호 사업자등록번호 회원가입 이용 신청 업체 추가 업체 등록 번호 바꾸기 휴대폰',
    steps: [
      {
        id: 'login',
        title: '**Google로 로그인**을 눌러요',
        text: 'eatbid.net에서 **로그인**을 누르면 나오는 화면이에요. 가입할 때도 이 단추를 눌러요.',
        picture: 'login'
      },
      {
        id: 'begin',
        title: '**시작하기**를 눌러요',
        text: '처음 로그인했을 때 한 번만 나와요.',
        picture: 'begin'
      },
      {
        id: 'register',
        title: '**사업장 추가**를 눌러요',
        text: '사업자번호 숫자 10자리를 적고 이 단추를 눌러요. 하나 더 추가할 때는 **내 계정**의 **사업장** 칸을 누르면 같은 단추가 나와요.',
        picture: 'register'
      }
    ]
  },
  INSTALL_ARTICLE,
  {
    slug: 'value-pass-waiting',
    title: '이용권 입금하기',
    lead: '이용권이 있으면 계약한 지역의 공고에 eatbid 추천이 나와요.',
    before:
      '사업장을 아직 등록하지 않았으면 [로그인하고 사업장 등록하기](sign-in-and-register)를 먼저 해요.',
    words: '계좌 돈 결제 요금 이용권과 입금 이용권 발급 이용권 받기 전화번호 바꾸기',
    todo: [
      '**내 계정**의 **로그인과 연락처** 칸을 눌러 연락받을 번호를 적고 **번호 적기**를 눌러요. 적어 둔 번호가 바뀌었으면 새 번호를 적고 **번호 바꾸기**를 눌러요.',
      '담당자가 그 번호로 전화해 입금할 계좌를 알려 드려요.',
      '안내받은 계좌로 입금해요. 입금이 확인되면 이용권이 발급돼요.',
      '**내 계정**의 **이용권** 칸에서 남은 날을 확인해요.'
    ]
  }
];
