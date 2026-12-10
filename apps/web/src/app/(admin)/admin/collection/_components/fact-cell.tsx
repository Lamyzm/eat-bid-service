/** @module 책임: 수집 관제의 라벨+값 칸(라벨 위, 값 아래, 둘째 줄 선택)을 보드 요약 띠와 모드 상세 요약이 같은 꼴로 그린다(#576). */
import { cn } from '@/shared/lib/cn';

export function FactCell({
  label,
  value,
  note,
  valueClassName
}: {
  readonly label: string;
  readonly value: React.ReactNode;
  readonly note?: React.ReactNode;
  readonly valueClassName?: string;
}) {
  return (
    <div className='grid content-start gap-1 px-5 py-4'>
      <dt className='text-label text-ink-3'>{label}</dt>
      <dd className={cn('text-body font-bold text-ink-1 tabular-nums', valueClassName)}>{value}</dd>
      {note === undefined ? null : (
        <dd className='text-label break-keep text-ink-3 tabular-nums'>{note}</dd>
      )}
    </div>
  );
}

/** 칸들을 한 판에 가로로 나눠 담는다. 칸 사이는 선으로 가른다(`·` 띠가 아니라 칸). */
export function FactBand({
  label,
  children
}: {
  readonly label: string;
  readonly children: React.ReactNode;
}) {
  return (
    // `dl`은 이름을 받는 역할이 없어 묶음 이름을 감싼 group에 둔다.
    <div role='group' aria-label={label}>
      <dl className='grid grid-flow-col auto-cols-fr divide-x divide-line rounded-panel border border-line bg-panel'>
        {children}
      </dl>
    </div>
  );
}
