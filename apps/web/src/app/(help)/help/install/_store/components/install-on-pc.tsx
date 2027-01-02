/** @module 책임: 휴대폰으로 연 사람에게 설치는 PC에서 한다고 말하고, PC에서 열 주소를 보내거나 복사하게 한다(#1596). */
'use client';

import { buildHelpArticleRoute } from '@/routing/help';
import { PRODUCTION_SITE_ORIGIN } from '@/shared/lib/external-urls';
import { Button } from '@/shared/ui/button';

import { useSendAddress } from '../hooks/use-send-address';

import './install-on-pc.css';

const INSTALL_PATH = buildHelpArticleRoute('install');
const INSTALL_URL = `${PRODUCTION_SITE_ORIGIN}${INSTALL_PATH}`;
/** 받아 적기 쉽게 `https`를 뺀 주소다. */
const INSTALL_ADDRESS = `${new URL(PRODUCTION_SITE_ORIGIN).host}${INSTALL_PATH}`;

const TITLE_ID = 'install-on-pc-title';

export function InstallOnPc() {
  const { copied, send, copy } = useSendAddress(INSTALL_URL);
  return (
    <section data-slot='install-on-pc' aria-labelledby={TITLE_ID}>
      <h2 id={TITLE_ID}>확장 설치는 PC에서 해요</h2>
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
    </section>
  );
}
