/** @module 책임: 앱 안의 브라우저에서 로그인을 누른 사람에게 어느 브라우저에서 열지 말하고 주소를 복사해 준다. 복사가 막히면 고를 수 있는 주소를 그 자리에 둔다. */
'use client';

import { useState, type RefCallback } from 'react';

import { Button } from '@/shared/ui/button';

import { copyText } from '../utils/copy-text';
import { openInSentence, type InAppExit } from '../utils/in-app-browser';

type Copy = 'idle' | 'copied' | 'failed';
const COPIED = '복사했어요';
const FAILED = '복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.';

interface OpenOutsideProps {
  readonly exit: InAppExit;
  /** 로그인 단추를 다시 누른 사람을 다음에 할 일로 데려갈 자리다. */
  readonly nextRef: RefCallback<HTMLElement>;
}

export function OpenOutside({ exit, nextRef }: OpenOutsideProps) {
  const [copy, setCopy] = useState<Copy>('idle');
  async function copyAddress() {
    // 비웠다가 채워야 다시 눌렀을 때도 결과를 다시 읽어 준다.
    setCopy('idle');
    setCopy((await copyText(exit.address)) ? 'copied' : 'failed');
  }
  return (
    <div className='login-note login-outside'>
      <p>{openInSentence(exit)}</p>
      {copy === 'failed' ? (
        <span ref={nextRef} tabIndex={-1} className='login-address'>
          {exit.address}
        </span>
      ) : (
        <Button
          ref={nextRef}
          type='button'
          variant='secondary'
          className='login-copy'
          onClick={() => void copyAddress()}
        >
          {copy === 'copied' ? COPIED : '주소 복사'}
        </Button>
      )}
      <span role='status' className='sr-only'>
        {copy === 'idle' ? '' : copy === 'copied' ? COPIED : FAILED}
      </span>
    </div>
  );
}
