/**
 * @module 책임: 위 머리의 로고(소수점 표지와 eatbid 글자)를 업무 셸과 공개 셸이 같은 모양으로 쓰도록 한 곳에 두고, 가는 곳 둘(대시보드·랜딩)과
 * 그 이름을 짝지어 가진다. 크기는 52 머리에 맞춘 표지 20·글자 17이다(토스증권 로고 글자 높이 18 실측, #971). 로고 빛은 표지를 감싼 자리에
 * 업무 머리가 CSS로 얹는다.
 */
import Link from 'next/link';

import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
import { LANDING_PATH } from '@/routing/landing';

import { BrandMark } from './brand-mark';

const DESTINATIONS = {
  dashboard: { href: DASHBOARD_HOME_PATH, label: 'eatbid 내 홈으로' },
  landing: { href: LANDING_PATH, label: 'eatbid 처음으로' }
} as const;

/** 로고가 여는 곳이다. 업무 화면은 대시보드, 로그인하지 않아도 보는 화면(랜딩·약관·방침·도움말·로그인)은 랜딩이다. */
export type BrandDestination = keyof typeof DESTINATIONS;

export function BrandLink({ to }: { readonly to: BrandDestination }) {
  const { href, label } = DESTINATIONS[to];
  return (
    <Link
      href={href}
      // 로고는 모든 화면에 있다. 미리 불러오면 화면을 열 때마다 누르지 않은 화면을 한 번 더 읽는다(2026-12-19 운영 측정 1.3초·3.2초짜리
      // `/?_rsc` 요청). 대시보드는 위 메뉴의 같은 주소가 이미 미리 받아 둔다.
      prefetch={false}
      aria-label={label}
      className='pressable flex shrink-0 items-center gap-1.5 text-body font-extrabold tracking-tight text-ink-1 hover:opacity-80'
    >
      {/* 업무 머리는 이 자리에 로고 빛을 얹는다(workspace-layout.css의 `[data-header-glass]`). 표지 모양은 그대로다. */}
      <span data-slot='brand-mark' className='inline-flex'>
        <BrandMark className='size-5' />
      </span>
      eatbid
    </Link>
  );
}
