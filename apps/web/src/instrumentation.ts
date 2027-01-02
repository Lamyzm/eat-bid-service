/** @module 책임: 서버 runtime의 Sentry를 켜고 요청 오류를 보고한다. 보내기 전에 투찰 기록 링크의 값을 가린다(ADR 0163). */
import * as Sentry from '@sentry/nextjs';

import { withoutRecordLinks } from '@/shared/lib/record-link-mask';

const sentryOptions: Sentry.NodeOptions | Sentry.EdgeOptions = {
  // Sentry DSN
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Enable Spotlight in development
  spotlight: process.env.NODE_ENV === 'development',

  // Adds request headers and IP for users, for more info visit
  sendDefaultPii: true,

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: 1,

  beforeSend: (event) => withoutRecordLinks(event),
  beforeSendTransaction: (event) => withoutRecordLinks(event),
  beforeSendSpan: (span) => withoutRecordLinks(span),

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false
};

export async function register() {
  if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      // Node.js Sentry configuration
      Sentry.init(sentryOptions);
    }

    if (process.env.NEXT_RUNTIME === 'edge') {
      // Edge Sentry configuration
      Sentry.init(sentryOptions);
    }
  }
}

export const onRequestError = Sentry.captureRequestError;
