/**
 * @module 책임: 로고가 화면이 되는 로그인 무대의 뼈대 — 머리(로고·도움말), 로그인 칸, 약관 링크, 그림 자리 — 와 그 순서를 소유한다. 업무 메뉴와 찾기는
 * 두지 않는다. 자리와 크기는 `login-stage.css`가 창의 폭·높이만으로 정해 자바스크립트가 오기 전에도 제자리에 선다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandLink } from '@/shell/layout/brand-link';

import './login-stage.css';

interface LoginStageProps {
  /** 네모 자리의 그림과 그 글이다. 로고 모양(`LoginShapes`)까지 그림이 그린다. */
  readonly figure: ReactNode;
  readonly children: ReactNode;
}

export function LoginStage({ figure, children }: LoginStageProps) {
  return (
    <div data-slot='login-stage' className='login-stage'>
      <div className='login-scene'>
        <a href='#main-content' className='login-skip'>
          본문으로 건너뛰기
        </a>
        <div className='login-column'>
          <header className='login-head'>
            <BrandLink to='landing' />
            <Link href='/extension' className='login-help login-extension'>
              확장 설치
            </Link>
            <Link href='/help' className='login-help'>
              도움말
            </Link>
          </header>
          <main id='main-content' tabIndex={-1} className='login-main'>
            {children}
          </main>
          <footer className='login-foot'>
            <Link href='/terms'>이용약관</Link>
            {/* 개인정보처리방침은 다른 고지와 구분되게 굵게 둔다(개인정보보호위원회 처리방침 작성지침의 공개 방법). */}
            <Link href='/privacy' className='login-privacy'>
              개인정보처리방침
            </Link>
          </footer>
        </div>
        {figure}
      </div>
    </div>
  );
}
