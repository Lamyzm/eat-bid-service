/**
 * @module 책임: 랜딩 위 머리의 쪽 안 메뉴(AI 추천·업체 사례·자주 묻는 질문)와 로그인·이용 신청 입구를 시안 L1의 꼴로 그린다. 메뉴는 같은
 * 쪽 안의 자리로만 가므로 세션이 없어도 튕기지 않는다. 요금 메뉴는 요금 방식이 정해지기 전이라 두지 않는다(사장님 2026-12-18).
 */
import Link from 'next/link';

const MENU = [
  { href: '#s-stage', label: 'AI 추천' },
  { href: '#s-stories', label: '업체 사례' },
  { href: '#s-faq', label: '자주 묻는 질문' }
] as const;

export function LandingHeader() {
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
        <Link className='btn sm s' href='/login'>
          로그인
        </Link>
        <Link className='btn sm p' href='/login'>
          이용 신청하기
        </Link>
      </div>
    </>
  );
}
