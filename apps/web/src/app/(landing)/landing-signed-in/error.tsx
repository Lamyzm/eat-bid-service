/** @module 책임: 로그인한 사람의 랜딩이 실패했을 때 같은 머리와 바닥글 안에 전체 화면 오류 한 모양(끊김 또는 다시 시도·참조 번호)을 그린다. */
'use client';

import type { ComponentProps } from 'react';

import { PageErrorBoundary } from '@/shared/ui/page-failure';

import { LandingShell } from '../_components/landing-shell';

export default function LandingError(props: ComponentProps<typeof PageErrorBoundary>) {
  return (
    <LandingShell visitor='signed-in'>
      <PageErrorBoundary {...props} />
    </LandingShell>
  );
}
