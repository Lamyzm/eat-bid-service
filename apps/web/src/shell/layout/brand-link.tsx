/**
 * @module 책임: 위 머리의 로고(소수점 표지와 eatbid 글자)를 업무 셸과 공개 셸이 같은 모양으로 쓰도록 한 곳에 둔다. 크기는 52 머리에
 * 맞춘 표지 20·글자 17이다(토스증권 로고 글자 높이 18 실측, #971).
 */
import Link from 'next/link';

import { BrandMark } from './brand-mark';

export function BrandLink() {
  return (
    <Link
      href='/'
      // 로그인한 사람의 `/`는 게이트가 결과 화면으로 보내므로 미리 불러오기가 화면마다 결과 화면 전체를 서버에서 한 번 더 그렸다(2026-12-19
      // 운영 측정 1.3초·3.2초짜리 `/?_rsc` 요청). 누를 때만 읽는다.
      prefetch={false}
      aria-label='eatbid 처음으로'
      className='pressable flex shrink-0 items-center gap-1.5 text-body font-extrabold tracking-tight text-ink-1'
    >
      <BrandMark className='size-5' />
      eatbid
    </Link>
  );
}
