/**
 * @module 책임: 루트 레이아웃까지 깨졌을 때를 대체하는 전역 오류 경계다. 상태 사전의 `page.failed`(끊겼으면 `page.offline`)를 globals.css
 * 없이 인라인 스타일만으로 그리고 Sentry에 보고한다.
 */
'use client';

import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import * as Sentry from '@sentry/nextjs';
import { useEffect, type CSSProperties } from 'react';

import { stateActionLabel } from '@/shared/lib/state-action';
import { useOnline } from '@/shared/lib/use-online';
import { PageStateArt } from '@/shared/ui/state-art';

// global-error는 루트 레이아웃을 대신하므로 globals.css가 실리지 않는다. 색 토큰을 읽을 수 없어 색 글자값 대신 투명도와
// currentColor만 쓴다(색 글자값 검사, #240).
const BODY: CSSProperties = {
  margin: 0,
  display: 'flex',
  minHeight: '100dvh',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: 'system-ui, sans-serif',
  textAlign: 'center'
};
const BUTTON: CSSProperties = {
  marginTop: '1.5rem',
  height: '3rem',
  padding: '0 1.25rem',
  borderRadius: '0.75rem',
  border: '1px solid currentColor',
  background: 'transparent',
  font: 'inherit',
  fontWeight: 700,
  cursor: 'pointer'
};

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const online = useOnline();

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  // 끊긴 채로는 다시 시도해도 같은 화면이다. 다시 이어지면 스스로 경계를 푼다(state-words §3.1 page.offline).
  useEffect(() => {
    if (online) return;
    const again = () => reset();
    window.addEventListener('online', again, { once: true });
    return () => window.removeEventListener('online', again);
  }, [online, reset]);

  const code = online ? 'page.failed' : 'page.offline';
  const copy =
    code === 'page.failed'
      ? customerStateCopy('page.failed', error.digest ? { referenceId: error.digest } : {})
      : customerStateCopy('page.offline');

  return (
    <html lang='ko'>
      <title>{copy.title}</title>
      <body style={BODY}>
        <main style={{ padding: '1rem' }}>
          <div role={online ? 'alert' : 'status'}>
            {/* 개발 서버는 preflight를 실어 그림이 block이 된다. 글 가운데 정렬에 기대지 않고 줄 자체로 가운데에 둔다. */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <PageStateArt art={CUSTOMER_STATES[code].art} />
            </div>
            <h1
              style={{
                fontSize: '1.5rem',
                fontWeight: 800,
                lineHeight: 1.3,
                margin: '0.75rem 0 0.5rem'
              }}
            >
              {copy.title}
            </h1>
            {copy.detail.map((line) => (
              <p key={line} style={{ opacity: 0.7, margin: 0 }}>
                {line}
              </p>
            ))}
          </div>
          {online ? (
            <button type='button' onClick={() => reset()} style={BUTTON}>
              {stateActionLabel('page.failed', 'retry')}
            </button>
          ) : null}
        </main>
      </body>
    </html>
  );
}
