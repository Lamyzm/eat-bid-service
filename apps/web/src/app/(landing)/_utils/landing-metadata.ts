/** @module 책임: 랜딩의 제목·설명·canonical 주소를 가진다. 처음 온 사람과 로그인한 사람의 정적 화면이 둘 다 `/`로 열리므로 같은 값을 쓴다. */

import { LANDING_PATH } from '@/routing/landing';

/** 두 화면이 `constructMetadata`에 그대로 넘긴다. 제목 안에 이미 사이트 이름이 있어 뒤에 붙이지 않는다(#569). */
export const LANDING_METADATA = {
  absoluteTitle: 'eatbid — 얼마에 넣을지 고민될 때 AI가 알려드려요',
  description:
    '얼마에 넣을지 고민될 때 AI가 알려드려요. 전국 급식 공고를 학습한 AI가 우리 업체에 맞는 금액을 추천하고, eaT 옆에서 버튼 한 번으로 입찰금액 칸을 채워요.',
  path: LANDING_PATH
} as const;
