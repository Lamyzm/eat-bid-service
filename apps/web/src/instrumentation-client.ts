/**
 * @module 책임: 브라우저에서 앱 코드보다 먼저 도는 자리로서 지원 하한 polyfill 적용과 Sentry 초기화의 순서를 소유한다.
 */

// 첫 import여야 한다. Next는 이 파일을 hydration 전에 동기로 실행하고, ESM import는 적힌 순서로 평가되므로
// 여기서 메운 메서드가 Sentry와 앱 모듈 평가보다 먼저 자리를 잡는다(#1105, Next 문서 instrumentation-client "Polyfills").
import '@/shared/lib/browser-floor-polyfills';

// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
import * as Sentry from '@sentry/nextjs';

import { withoutRecordLinks } from '@/shared/lib/record-link-mask';

if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

    // Adds request headers and IP for users, for more info visit
    sendDefaultPii: true,

    // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
    tracesSampleRate: 1,

    // 기록 링크의 값은 로그인 없이 여는 열쇠라 보고에 싣지 않는다(ADR 0163).
    beforeSend: (event) => withoutRecordLinks(event),
    beforeSendTransaction: (event) => withoutRecordLinks(event),
    beforeSendSpan: (span) => withoutRecordLinks(span),

    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false
  });
}

// Required by Next.js to instrument router transitions for Sentry tracing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Sentry SDK v10 typing mismatch
export const onRouterTransitionStart = (Sentry as any).captureRouterTransitionStart;
