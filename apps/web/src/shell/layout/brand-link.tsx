/**
 * @module 책임: 위 머리의 로고(소수점 표지와 eatbid 글자)를 업무 셸과 공개 셸이 같은 모양으로 쓰도록 한 곳에 둔다. 크기는 52 머리에
 * 맞춘 표지 20·글자 17이다(토스증권 로고 글자 높이 18 실측, #971). 로고 빛은 표지를 감싼 자리에 업무 머리가 CSS로 얹는다.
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
      {/* 업무 머리는 이 자리에 로고 빛을 얹는다(workspace-layout.css의 `[data-header-glass]`). 표지 모양은 그대로다. */}
      <span data-slot='brand-mark' className='inline-flex'>
        <BrandMark className='size-5' />
      </span>
      eatbid
    </Link>
  );
}
