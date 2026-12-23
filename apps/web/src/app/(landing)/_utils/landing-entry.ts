/** @module 책임: 랜딩의 시작 단추가 보는 사람(처음 온 사람·로그인한 사람)에 따라 무엇이라 부르고 어디를 여는지 정한다(#1269). */
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';

/** 랜딩을 보는 사람이다. `config/landing-rewrites.ts`가 세션 쿠키 유무로 두 정적 화면 가운데 하나를 고른다. */
export type LandingVisitor = 'guest' | 'signed-in';

export const LANDING_ENTRY = {
  guest: { href: '/login', label: '이용 신청하기' },
  'signed-in': { href: DASHBOARD_HOME_PATH, label: '내 홈으로' }
} as const satisfies Record<LandingVisitor, { readonly href: string; readonly label: string }>;
