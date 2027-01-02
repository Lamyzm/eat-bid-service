/**
 * @module 책임: 랜딩 위 머리의 메뉴(쪽 안의 AI 추천·지난 기록 비교·자주 묻는 질문)와 `확장 설치`·들어가는 단추를 시안 L1의 꼴로 그린다. 처음 온 사람에게는
 * 확장 설치·로그인·이용 신청 셋, 로그인한 사람에게는 확장 설치·`내 홈으로` 둘이다(#1269·#1630). 확장이 중심 기능이라 설치 단추는 메뉴 글이 아니라
 * 같은 크기의 보조 단추다. 휴대폰에서는 설치할 수 없어 머리에 두지 않고 바닥글만 둔다. 메뉴는 같은 쪽 안의 자리로만 가므로 세션이 없어도 튕기지 않는다.
 * 요금 메뉴는 요금 방식이 정해지기 전이라 두지 않는다(사장님 2026-12-18).
 */
import Link from 'next/link';

import type { LandingVisitor } from '../_utils/landing-entry';
import { LandingEntryLink } from './landing-entry-link';

const MENU = [
  { href: '#s-stage', label: 'AI 추천' },
  { href: '#s-stories', label: '지난 기록 비교' },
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
      </nav>
      <div className='l1-acts'>
        <span className='hidden sm:contents'>
          <Link className='btn sm s' href='/help/install'>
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
