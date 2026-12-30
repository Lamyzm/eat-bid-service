/**
 * @module 책임: 펼친 내용의 자리다. 받는 동안 뼈대를, 받지 못하면 그 칸에만 `다시 시도`를 보이고, 여는 일과 다시 시도 하나하나를 새 시도로 센다
 * (`FullAttempt`).
 */
'use client';

import { useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { SectionBoundary } from '@/shared/ui/section-boundary';

import { FullAttempt } from './lazy-full';
import { FullSkeleton } from './tile-skeleton';

const newAttempt = () => Symbol('펼친 내용 시도');

export function FullPlace({
  id,
  subject,
  children
}: {
  /** 누름 단추의 `aria-controls`가 가리키는 이름이다. */
  readonly id: string;
  readonly subject: string;
  readonly children: ReactNode;
}) {
  // 닫으면 이 부품이 사라지므로 다시 열 때마다 새 시도다.
  const [attempt, setAttempt] = useState(newAttempt);
  // 뼈대가 한 번 보였으면 내용은 떠오르지 않고 그 자리에서 바뀐다. 또 떠오르면 이미 선 흰 판이 사라졌다 나타난다.
  const [hasWaited, setHasWaited] = useState(false);
  const skipRepeat = useSkipRepeat();
  return (
    <FullAttempt value={attempt}>
      <div
        id={id}
        data-slot='tile-stage'
        data-waited={hasWaited || undefined}
        onClickCapture={skipRepeat}
      >
        <SectionBoundary
          subject={subject}
          skeleton={<FullSkeleton onShown={() => setHasWaited(true)} />}
          onRetry={() => setAttempt(newAttempt)}
        >
          {children}
        </SectionBoundary>
      </div>
    </FullAttempt>
  );
}

/** 두 번 눌러 연 칸의 둘째 누름은 방금 펼쳐진 내용에 떨어져 다른 달이나 줄을 고른다. 펼친 뒤 새로 시작한 누름부터 받는다. */
function useSkipRepeat() {
  const hasStarted = useRef(false);
  return (event: MouseEvent) => {
    if (event.detail <= 1) hasStarted.current = true;
    if (hasStarted.current) return;
    event.preventDefault();
    event.stopPropagation();
  };
}
