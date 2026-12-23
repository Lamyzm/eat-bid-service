/** @module 책임: 값이 막대로 깔리는 한 줄(이름 왼쪽, 숫자 오른쪽)을 칸 색으로 그린다. 순위·품목처럼 줄끼리 견주는 칸들이 함께 쓴다.
 * 글자가 막대 위에 얹히므로 표지 색이 글자보다 충분히 밝은 호박·청록·옅은 파랑 칸에서만 쓴다. */
import { cn } from '@/shared/lib/cn';

export function BarRow({
  label,
  value,
  ratio,
  mine = false,
  className
}: {
  readonly label: string;
  readonly value: string;
  /** 가장 긴 줄을 1로 본 길이다. */
  readonly ratio: number;
  /** 내 사업장 줄이다. 칸 색과 상관없이 옅은 파랑으로 선다. */
  readonly mine?: boolean;
  readonly className?: string;
}) {
  return (
    <li data-tile-tone={mine ? 'sky' : undefined} className='pb-1.25 text-tile-ink last:pb-0'>
      <span
        className={cn(
          'relative isolate flex h-[clamp(1.5rem,14cqh,2.75rem)] items-center justify-between gap-2 overflow-hidden rounded-nav px-2.5 text-label font-bold tabular-nums',
          mine ? 'bg-tile-ground' : 'bg-tile-track',
          className
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0 left-0 -z-1 rounded-nav',
            mine ? 'bg-tile-track' : 'bg-tile-mark'
          )}
          style={{ width: `${ratio * 100}%` }}
        />
        <span className='truncate'>{label}</span>
        <span>{value}</span>
      </span>
    </li>
  );
}
