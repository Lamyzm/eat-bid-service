/**
 * @module 책임: 화면 route의 오류 경계가 그리는 한 모양을 소유한다. 인터넷이 끊겼으면 `page.offline`을, 아니면 `block.read-failed`와
 * `다시 시도`를 그리고, 끊겼다가 다시 이어지면 사용자가 누르지 않아도 화면을 다시 받는다.
 */
'use client';

import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import { useEffect, useRef } from 'react';

import { useOnline } from '@/shared/lib/use-online';

import { ReadFailure } from './empty-state';
import { StatePage } from './state-page';

type RouteFailureProps = {
  /** 무엇을 못 불러왔는지다(`결과`, `공고`). */
  readonly subject: string;
  /** Next 오류 경계의 `retry`다 — 서버 화면을 다시 받고 경계를 푼다. */
  readonly retry: () => void;
};

/**
 * 5xx·시간 초과와 끊김을 같은 문장으로 말하면 끊긴 사용자는 `다시 시도`를 눌러도 같은 화면만 본다. 끊김은 할 일이 "다시 이어지기를
 * 기다리기"뿐이라 단추를 두지 않고 이어지는 순간 스스로 다시 받는다(state-words §3.1 `page.offline`).
 */
export function RouteFailure({ subject, retry }: RouteFailureProps) {
  const online = useOnline();
  const wasOffline = useRef(!online);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (wasOffline.current) {
      wasOffline.current = false;
      retry();
    }
  }, [online, retry]);

  if (!online) {
    const offline = customerStateCopy('page.offline');
    return (
      <StatePage
        art={CUSTOMER_STATES['page.offline'].art}
        title={offline.title}
        headingLevel={2}
        className='py-8'
      />
    );
  }
  return <ReadFailure size='page' subject={subject} onRetry={retry} />;
}
