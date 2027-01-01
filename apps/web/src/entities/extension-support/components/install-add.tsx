/**
 * @module 책임: 설치 안내 1번과 2번 아래의 큰 행동 — 크롬·엣지면 스토어를 새 탭으로 여는 단추와 할 일 한 문장, 아니면 열 곳 — 을 그린다. 서버
 * 그림부터 단추를 그려, 브라우저를 안 뒤에도 자리가 바뀌지 않는다(#1596).
 */
'use client';

import type { ReactNode } from 'react';

import { CHROME_DOWNLOAD_URL } from '@/shared/lib/external-urls';

import { useAddPlace } from '../hooks/use-add-place';

import { SidePanelTooOld } from './side-panel-too-old';
import { StepSentence } from './step-sentence';

function BigLink({
  href,
  onOpen,
  children
}: {
  readonly href: string;
  readonly onOpen?: () => void;
  readonly children: ReactNode;
}) {
  return (
    <a data-slot='walk-get' href={href} target='_blank' rel='noopener noreferrer' onClick={onOpen}>
      {children}
      <span className='sr-only'> (새 탭)</span>
    </a>
  );
}

export function InstallAdd({
  storeUrl,
  edge,
  onOpen
}: {
  readonly storeUrl: string | null;
  readonly edge: boolean;
  readonly onOpen: () => void;
}) {
  const place = useAddPlace(storeUrl);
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
      return storeUrl === null ? null : (
        <>
          <BigLink href={storeUrl} onOpen={onOpen}>
            {edge ? '엣지에 추가' : '크롬에 추가'}
          </BigLink>
          <p>
            <StepSentence text='새 탭이 열려요. **1번과 2번대로 하고 이 화면으로 돌아와요.**' />
          </p>
        </>
      );
  }
}
