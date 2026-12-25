/** @module 책임: 앱 안의 브라우저에서 로그인을 누른 사람에게 어느 브라우저에서 열지 말하고 주소를 복사해 준다. 로그인 칸의 안내 자리를 그대로 쓴다. */
'use client';

import { useState } from 'react';

import { Button } from '@/shared/ui/button';

type Copy = 'idle' | 'copied' | 'failed';
const COPY_LABEL: Record<Copy, string> = {
  idle: '주소 복사',
  copied: '복사했어요',
  failed: '복사하지 못했어요'
};

export function OpenOutside({
  browser,
  address
}: {
  readonly browser: string;
  readonly address: string;
}) {
  const [copy, setCopy] = useState<Copy>('idle');
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopy('copied');
    } catch {
      // 앱 안의 브라우저 가운데 복사를 막는 것이 있다. 성공한 척하면 붙여 넣을 때 앞서 복사한 것이 나온다.
      setCopy('failed');
    }
  }
  return (
    <div className='login-note login-outside'>
      <p>{browser}에서 열어 주세요.</p>
      <Button
        type='button'
        variant='secondary'
        className='login-copy'
        onClick={() => void copyAddress()}
      >
        <span aria-live='polite'>{COPY_LABEL[copy]}</span>
      </Button>
    </div>
  );
}
