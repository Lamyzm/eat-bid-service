/**
 * @module 책임: 화면 틀이 없는 route(로그인·처음 설정·개인정보처리방침)의 오류 경계가 그리는 전체 화면 한 모양을 소유한다. 끊겼으면
 * `page.offline`, 아니면 `page.failed`와 `다시 시도`·참조 번호를 그리고, 끊겼다가 이어지면 스스로 다시 받는다.
 */
'use client';

import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import { useEffect, useRef } from 'react';

import { stateActionLabel } from '@/shared/lib/state-action';
import { useOnline } from '@/shared/lib/use-online';

import { Button } from './button';
import { StatePage } from './state-page';

type PageFailureProps = {
  /** Next가 서버 오류에 붙이는 digest다. 사용자가 문의할 때 서버 기록을 찾는 참조 번호로 보인다. */
  readonly digest?: string;
  /** Next 오류 경계의 `retry`다. */
  readonly retry: () => void;
};

export function PageFailure({ digest, retry }: PageFailureProps) {
  const online = useOnline();
  const wasOffline = useRef(!online);
  const titleRef = useRef<HTMLHeadingElement>(null);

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

  if (!online)
    return (
      <StatePage
        art={CUSTOMER_STATES['page.offline'].art}
        title={customerStateCopy('page.offline').title}
      />
    );
  const copy = customerStateCopy(
    'page.failed',
    digest === undefined ? {} : { referenceId: digest }
  );
  return (
    <StatePage
      role='alert'
      art={CUSTOMER_STATES['page.failed'].art}
      title={copy.title}
      detail={copy.detail}
      titleRef={titleRef}
      actions={
        <Button
          onClick={() => {
            retry();
            titleRef.current?.focus();
          }}
        >
          {stateActionLabel('page.failed', 'retry')}
        </Button>
      }
    />
  );
}

/**
 * 화면 틀이 없는 route의 `error.tsx`가 그대로 내보내는 오류 경계다. 세 route가 같은 모양이라 파일마다 같은 몸통을 복제하지 않는다.
 */
export function PageErrorBoundary({
  error,
  retry
}: {
  readonly error: Error & { readonly digest?: string };
  readonly retry: () => void;
}) {
  return <PageFailure digest={error.digest} retry={retry} />;
}
