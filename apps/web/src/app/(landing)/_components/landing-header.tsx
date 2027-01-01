/**
 * @module 책임: 랜딩 위 머리의 메뉴(쪽 안의 AI 추천·업체 사례·자주 묻는 질문과 `확장 설치` 화면)와 들어가는 단추를 시안 L1의 꼴로 그린다. 처음 온 사람에게는
 * 로그인·이용 신청 둘, 로그인한 사람에게는 `내 홈으로` 하나다(#1269). 메뉴는 같은 쪽 안의 자리와 로그인 없이 열리는 화면으로만 가므로 세션이 없어도 튕기지 않는다. 요금 메뉴는 요금 방식이 정해지기 전이라 두지 않는다(사장님 2026-12-18).
 */
import Link from 'next/link';

import type { LandingVisitor } from '../_utils/landing-entry';
import { LandingEntryLink } from './landing-entry-link';

const MENU = [
  { href: '#s-stage', label: 'AI 추천' },
  { href: '#s-stories', label: '업체 사례' },
  { href: '#s-faq', label: '자주 묻는 질문' }
] as const;

export function LandingHeader({ visitor }: { readonly visitor: LandingVisitor }) {
  return (
    <>
      <nav aria-label='메뉴' className='l1-nav hidden nav:flex'>
        {MENU.map((item) => (
          <a key={item.href} href={item.href}>
            {item.label}
          </a>
        ))}
        <Link href='/extension'>확장 설치</Link>
      </nav>
      <div className='l1-acts'>
        {/* 메뉴가 접히는 좁은 PC 창(노트북의 125% 배율)에서도 설치 화면으로 갈 길을 둔다. 휴대폰에서는 설치할 수 없어 바닥글만 둔다. */}
        <span className='hidden sm:contents nav:hidden'>
          <Link className='btn sm s' href='/extension'>
            확장 설치
          </Link>
        </span>
        {visitor === 'guest' ? (
          <Link className='btn sm s' href='/login'>
            로그인
          </Link>
        ) : null}
        <LandingEntryLink visitor={visitor} className='btn sm p' />
      </div>
    </>
  );
}
