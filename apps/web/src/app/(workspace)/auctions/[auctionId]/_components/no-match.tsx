/** @module 책임: 고른 조건에 맞는 공고가 없다는 말과 처음 조건으로 돌아가는 단추를 세운다. 놓이는 자리의 크기와 바탕은 부르는 칸이 정한다. */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

export function NoMatch({
  onReset,
  className
}: {
  /** 처음 조건 그대로면 되돌릴 것이 없어 null이다. */
  readonly onReset: (() => void) | null;
  readonly className: string;
}) {
  return (
    <div
      className={cn(
        'grid place-content-center justify-items-center gap-2 text-control text-ink-3',
        className
      )}
    >
      <p>이 조건에 맞는 공고가 없어요</p>
      {onReset === null ? null : (
        <Button variant='neutral' size='md' onClick={onReset}>
          초기화
        </Button>
      )}
    </div>
  );
}
