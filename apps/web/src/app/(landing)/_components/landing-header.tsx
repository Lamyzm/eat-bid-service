/**
 * @module 책임: 랜딩 위 머리의 쪽 안 메뉴(쓰는 방법·업체 이야기·자주 묻는 질문, 요금이 정해지면 이용 요금)와 로그인·이용 신청 입구를
 * 그린다. 메뉴는 같은 쪽 안의 자리로만 가므로 세션이 없어도 튕기지 않는다.
 */
import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';

import { PLAN_PRICE } from '../_utils/landing-plan';

/** 랜딩 각 구역의 id와 메뉴 이름이다. 구역 쪽은 같은 id를 `LANDING_SECTION`에서 읽는다. */
export const LANDING_SECTION = {
  how: 'how',
  story: 'story',
  price: 'price',
  faq: 'faq'
} as const;

// 요금 금액이 정해지기 전에는 '이용 요금' 메뉴를 두지 않는다. 눌러 간 자리에 금액이 없으면 사장님이 거기서 멈춘다.
const MENU = [
  { href: `#${LANDING_SECTION.how}`, label: '쓰는 방법' },
  { href: `#${LANDING_SECTION.story}`, label: '업체 이야기' },
  ...(PLAN_PRICE === null ? [] : [{ href: `#${LANDING_SECTION.price}`, label: '이용 요금' }]),
  { href: `#${LANDING_SECTION.faq}`, label: '자주 묻는 질문' }
];

export function LandingHeader() {
  return (
    <>
      <nav aria-label='메뉴' className='hidden nav:block'>
        <ul className='flex gap-2'>
          {MENU.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className='pressable inline-flex min-h-11 items-center rounded-control px-3 text-body font-semibold text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50'
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className='ms-auto flex items-center gap-2'>
        <Link
          href='/login'
          className='pressable inline-flex min-h-11 items-center rounded-control px-3 text-label font-semibold text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50'
        >
          로그인
        </Link>
        <Link href='/login' className={buttonVariants({ size: 'sm' })}>
          이용 신청하기
        </Link>
      </div>
    </>
  );
}
