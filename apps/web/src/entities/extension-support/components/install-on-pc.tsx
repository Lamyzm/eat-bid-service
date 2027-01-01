/**
 * @module 책임: 휴대폰으로 연 사람에게 설치는 PC에서 한다고 말하고, PC에서 열 주소를 보내거나 복사하게 한다. 사진으로 가는 길은 놓는 화면이
 * 넣는다 — 도움말에서는 다른 화면으로, 설치 화면에서는 그 자리의 1번으로 간다(#1596).
 */
'use client';

import { useId, type ReactNode } from 'react';

import { PRODUCTION_SITE_ORIGIN } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';

import { useSendAddress } from '../hooks/use-send-address';

import './install-on-pc.css';

const INSTALL_PATH = '/extension';
const INSTALL_URL = `${PRODUCTION_SITE_ORIGIN}${INSTALL_PATH}`;
/** 받아 적기 쉽게 `https`를 뺀 주소다. */
const INSTALL_ADDRESS = `${new URL(PRODUCTION_SITE_ORIGIN).host}${INSTALL_PATH}`;

export function InstallOnPc({ photos }: { readonly photos: ReactNode }) {
  const { copied, send, copy } = useSendAddress(INSTALL_URL);
  // 도움말은 첫 화면과 설치 안내에 이 칸을 하나씩 그려 둔다.
  const titleId = useId();
  return (
    <section data-slot='install-on-pc' aria-labelledby={titleId}>
      <h2 id={titleId}>확장 설치는 PC에서 해요</h2>
      <p>eaT를 쓰는 PC의 크롬에서 이 주소를 열어요.</p>
      <strong data-slot='install-address'>{INSTALL_ADDRESS}</strong>
      <div data-slot='install-send'>
        <Button data-look='white' onClick={send}>
          주소 보내기
        </Button>
        <Button data-look='deep' onClick={copy}>
          {copied ? '복사했어요' : '복사'}
        </Button>
      </div>
      <span role='status' className='sr-only'>
        {copied ? '주소를 복사했어요' : ''}
      </span>
      {photos}
    </section>
  );
}
