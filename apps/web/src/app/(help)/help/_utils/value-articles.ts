/**
 * @module 책임: `값 넣기` 묶음의 글을 소유한다(#1713). 값은 eaT 입찰금액 칸에 들어가는 데까지만 안내하고, 제출은 사용자가 eaT에서 직접 한다(AGENTS 8).
 */
import { buildHelpArticleRoute, type HelpArticleSlug } from '@/routing/help';

import type { HelpArticle } from './help-article';
import { helpSign, signRow } from './help-signs';

const NO_VALUE: readonly HelpArticleSlug[] = ['value-not-yet', 'value-not-offered'];

export const VALUE_ARTICLES: readonly HelpArticle[] = [
  {
    slug: 'fill-amount',
    title: 'eaT에서 값 넣기',
    lead: 'eaT 공고 옆에서 eatbid를 열고, 추천값을 입찰금액 칸에 넣어요. PC\u00a0크롬에서 해요.',
    before: '확장이 아직 없으면 [크롬에 확장 설치하기](install)를 먼저 해요.',
    words: '금액 칸에 넣기 입찰금액 투찰 값 넣는 법 넣으려면 사용법',
    steps: [
      {
        id: 'open',
        title: '넣을 공고의 상세 화면을 열어요',
        text: '크롬에서 eaT에 로그인하고, 공고 목록에서 넣을 공고를 눌러요.',
        picture: 'eat-list'
      },
      {
        id: 'door',
        title: '**eatbid 열기**를 눌러요',
        text: '공고 상세 화면 오른쪽에 있어요. 누르면 옆에 eatbid 추천이 나와요.',
        picture: 'eat-door'
      },
      {
        id: 'go',
        title: '**금액 칸에 넣기**를 눌러요',
        text: '큰 숫자가 eatbid 추천이고, 그 아래가 금액이에요. 누르면 이 금액이 eaT 입찰금액 칸에 들어가요.',
        picture: 'eat-fill'
      },
      {
        id: 'check',
        title: '금액을 확인하고 입찰해요',
        text: '입찰금액 칸의 금액이 맞으면 eaT의 입찰 단추를 직접 눌러요.',
        picture: 'eat-amount'
      }
    ],
    extra: {
      id: 'stuck',
      title: '단추나 값이 안 보일 때',
      rows: [
        {
          title: 'eatbid 열기 단추가 없어요',
          note: '확장 열기',
          href: buildHelpArticleRoute('open-panel')
        },
        ...NO_VALUE.flatMap((slug) => {
          const sign = helpSign(slug);
          return sign === undefined ? [] : [{ ...signRow(sign), note: '문제 해결' }];
        })
      ]
    }
  },
  {
    slug: 'open-panel',
    title: '확장 열기',
    lead: 'eaT 공고 상세 화면에서 eatbid를 열어요. PC\u00a0크롬에서 해요.',
    words: 'eatbid 열기 단추가 없어요 안 보여요 패널 옆 화면 파란 e 압정 사이드 패널',
    steps: [
      {
        id: 'open-door',
        title: '**eatbid 열기**를 눌러요',
        text: 'eaT에 로그인하고 공고 상세 화면을 열면 오른쪽에 있어요.',
        picture: 'eat-door'
      },
      {
        id: 'open-mark',
        title: '단추가 없으면 파란 e를 눌러요',
        text: '주소창 오른쪽에 있어요. 누르면 똑같이 옆에 열려요.',
        picture: 'mark-open'
      },
      {
        id: 'open-pin',
        title: '파란 e도 없으면 압정을 눌러요',
        text: '퍼즐 모양 단추를 먼저 눌러요. 나온 목록의 eatbid 옆에 압정이 있어요. 목록에 eatbid가 없으면 [크롬에 확장 설치하기](install)부터 해요.',
        picture: 'pin'
      },
      {
        id: 'open-sign-in',
        title: '**eatbid 로그인**이 보이면 눌러요',
        text: '사업장을 등록한 Google 계정으로 로그인해요.',
        picture: 'eatbid-sign-in'
      }
    ]
  },
  {
    slug: 'value-notices',
    title: '값이 나오는 공고',
    lead: '계약한 지역의 공고에 eatbid 추천이 나와요. 지역과 품목마다 한 계정만 이용할 수 있어요.',
    words: '지역 품목 하한율 90% 값이 안 나오는 공고',
    facts: [
      '하한율이 90%가 아닌 공고에는 계약한 지역이라도 값이 나오지 않아요.',
      '참여할 업체가 적어 보이는 공고에도 값이 없을 수 있어요.',
      '값이 없는 공고도 공고 내용과 지난 개찰 결과는 볼 수 있어요.',
      '마감이 지난 공고에는 값이 새로 나오지 않아요.'
    ]
  }
];
