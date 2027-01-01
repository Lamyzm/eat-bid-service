/**
 * @module 책임: 짧은 사실 몇 개를 가운뎃점으로 이어 한 덩이 글로 그린다. 폭이 모자라면 사실 단위로 다음 행에 내리고, 점은 앞 사실 뒤에 남아 행 첫머리에 오지
 * 않는다.
 */
import { cn } from '@/shared/lib/cn';

export function FactLine({
  facts,
  className
}: {
  readonly facts: readonly string[];
  readonly className?: string;
}) {
  return (
    <p className={cn('flex flex-wrap gap-x-1 wrap-anywhere break-keep', className)}>
      {facts.map((fact, index) => (
        <span key={`${index}-${fact}`} className='min-w-0'>
          {fact}
          {index === facts.length - 1 ? null : ' ·'}
        </span>
      ))}
    </p>
  );
}
