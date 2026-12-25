/** @module 책임: 값 배정 표를 담는 흰 판과, 새 조건을 읽는 동안의 흐림을 그린다. */
import { cn } from '@/shared/lib/cn';

export function TablePanel({
  refreshing,
  children
}: {
  readonly refreshing: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <div
      aria-busy={refreshing || undefined}
      className={cn(
        'w-full min-w-0 overflow-hidden rounded-panel border border-line bg-panel transition-opacity',
        refreshing && 'opacity-60'
      )}
    >
      {children}
    </div>
  );
}
