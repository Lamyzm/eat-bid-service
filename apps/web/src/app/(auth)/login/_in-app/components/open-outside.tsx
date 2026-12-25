/** @module 책임: 앱 안의 브라우저에서 로그인을 누른 사람에게 어느 브라우저에서 열지 말하고 주소를 복사해 준다. 복사가 막히면 고를 수 있는 주소를 그 자리에 둔다. */
'use client';

import { useEffect, useRef, useState, type RefCallback } from 'react';

import { cn } from '@/shared/lib/cn';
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
  const address = useRef<HTMLSpanElement | null>(null);
  const failed = copy === 'failed';
  // 누른 단추가 주소로 바뀌며 사라진다. 초점을 두고 가면 키보드로 쓰는 사람이 화면 처음으로 돌아간다.
  useEffect(() => {
    if (failed) address.current?.focus();
  }, [failed]);
  async function copyAddress() {
    // 비웠다가 채워야 다시 눌렀을 때도 결과를 다시 읽어 준다.
    setCopy('idle');
    setCopy((await copyText(exit.address)) ? 'copied' : 'failed');
  }
  return (
    <div className={cn('login-note login-outside', failed && 'login-outside-failed')}>
      {/* 실패는 아래 status가 읽어 주므로 보이는 글은 두 번 읽히지 않게 한다. */}
      <p aria-hidden={failed || undefined}>{failed ? FAILED : openInSentence(exit)}</p>
      {failed ? (
        <span
          ref={(element) => {
            address.current = element;
            nextRef(element);
          }}
          tabIndex={-1}
          className='login-address'
        >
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
        {failed ? FAILED : copy === 'copied' ? COPIED : ''}
      </span>
    </div>
  );
}
