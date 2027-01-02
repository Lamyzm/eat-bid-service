/**
 * @module 책임: 설치 글 1번 단계의 큰 행동 — 크롬·엣지면 스토어를 새 탭으로 여는 단추, 아니면 열 곳 — 을 그린다. 서버 그림부터 단추를 그려, 브라우저를 안 뒤에도 자리가 바뀌지
 * 않는다(#1596).
 */
'use client';

import type { ReactNode } from 'react';

import { SidePanelTooOld } from '@/entities/extension-support/components/side-panel-too-old';
import { useAddPlace } from '@/entities/extension-support/hooks/use-add-place';
import { useIsEdge } from '@/entities/extension-support/hooks/use-browser-kind';
import { CHROME_DOWNLOAD_URL, EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';

import './store-button.css';

function BigLink({ href, children }: { readonly href: string; readonly children: ReactNode }) {
  return (
    <a
      data-slot='install-get'
      className={buttonVariants()}
      href={href}
      target='_blank'
      rel='noopener noreferrer'
    >
      {children}
      <span className='sr-only'> (새 탭)</span>
    </a>
  );
}

function Act() {
  const edge = useIsEdge();
  const place = useAddPlace(EXTENSION_STORE_URL);
  switch (place.kind) {
    case 'too-old':
      return <SidePanelTooOld advice={place.advice} />;
    case 'open-chrome':
    case 'open-pc':
      return (
        <>
          <BigLink href={CHROME_DOWNLOAD_URL}>크롬 받기</BigLink>
          <p>{place.kind === 'open-pc' ? 'PC의 크롬에서 열어 주세요' : '크롬에서 열어 주세요'}</p>
        </>
      );
    case 'gone':
      return null;
    case 'waiting':
    case 'add':
      return EXTENSION_STORE_URL === null ? null : (
        <>
          <BigLink href={EXTENSION_STORE_URL}>{edge ? '엣지에 추가' : '크롬에 추가'}</BigLink>
          <p>
            크롬 웹 스토어가 새 탭에 열려요. <strong>1번과 2번을 하고 이 화면으로 돌아와요.</strong>
          </p>
        </>
      );
  }
}

/** 손가락으로 쓰는 기기에서는 CSS가 감춘다. 그때는 `InstallOnPc`가 대신 보인다. */
export function StoreButton() {
  return (
    <div data-slot='help-install'>
      <Act />
    </div>
  );
}
