/** @module 책임: 말풍선 안의 공고번호 한 줄과 복사 단추를 그린다. 복사한 뒤에도 단추가 그 자리에 남아 줄이 움직이지 않고 초점이 사라지지 않는다. */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { FOCUS_RING } from './open-button-face';

export function NoticeNumber({
  bidNo,
  copied,
  onCopy
}: {
  readonly bidNo: string;
  readonly copied: boolean;
  readonly onCopy: () => void;
}) {
  return (
    <div className='mt-2.5 flex items-center gap-2 rounded-control bg-press py-1 pr-1 pl-3 text-label'>
      <span className='shrink-0 text-ink-2'>공고번호</span>
      <span className='min-w-0 font-semibold text-ink-1 tabular-nums'>{bidNo}</span>
      <Button
        variant='neutral'
        size='md'
        aria-label={copied ? '공고번호 복사됨' : '공고번호 복사'}
        onClick={onCopy}
        className={cn(
          'ml-auto w-16 px-0 max-sm:h-11',
          FOCUS_RING,
          copied ? 'bg-transparent text-ink-2' : 'bg-panel text-brand-strong hover:bg-brand-weak'
        )}
      >
        {copied ? '복사됨' : '복사'}
      </Button>
      <span role='status' className='sr-only'>
        {copied ? '공고번호를 복사했어요' : ''}
      </span>
    </div>
  );
}
