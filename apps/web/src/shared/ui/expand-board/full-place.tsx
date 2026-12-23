/**
 * @module 책임: 펼친 내용의 자리다. 받는 동안 뼈대를, 받지 못하면 그 칸에만 `다시 시도`를 보이고, 여는 일과 다시 시도 하나하나를 새 시도로 센다
 * (`FullAttempt`).
 */
'use client';

import { useState, type ReactNode } from 'react';

import { SectionBoundary } from '@/shared/ui/section-boundary';

import { FullAttempt } from './lazy-full';
import { FullSkeleton } from './tile-skeleton';

const newAttempt = () => Symbol('펼친 내용 시도');

export function FullPlace({
  subject,
  children
}: {
  readonly subject: string;
  readonly children: ReactNode;
}) {
  // 닫으면 이 부품이 사라지므로 다시 열 때마다 새 시도다.
  const [attempt, setAttempt] = useState(newAttempt);
  return (
    <FullAttempt value={attempt}>
      <SectionBoundary
        subject={subject}
        skeleton={<FullSkeleton />}
        onRetry={() => setAttempt(newAttempt)}
      >
        {children}
      </SectionBoundary>
    </FullAttempt>
  );
}
