/** @module 책임: 통화 화면을 읽는 동안 다 읽은 화면과 같은 틀로 자리를 잡는 뼈대를 그린다(#1693). */
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/skeleton';

import { SPEECH_HEIGHT, TALK_STACK } from '../_talk/components/speech-tile';
import { CallColumns, CallFrame, CallPanels, CallTiles } from './call-frame';

const TITLE_ID = 'call-title-loading';

export function CallScreenSkeleton() {
  return (
    <CallFrame
      titleId={TITLE_ID}
      bar={
        <>
          <h1 id={TITLE_ID} className='sr-only'>
            통화
          </h1>
          <Skeleton className='h-12 w-24 rounded-control max-sm:w-12' />
          <div className='grid gap-1'>
            <Skeleton className='h-6 w-28' />
            <Skeleton className='h-4 w-20' />
          </div>
          <Skeleton className='ms-auto h-12 w-22 rounded-control' />
        </>
      }
    >
      <CallColumns
        talk={
          <div className={TALK_STACK} aria-hidden>
            <Skeleton className={cn(SPEECH_HEIGHT, 'rounded-[24px]')} />
            <Skeleton className='h-11 rounded-control' />
            <Skeleton className='h-52 rounded-control' />
          </div>
        }
        facts={
          <>
            <CallTiles>
              <Skeleton className='rounded-[24px]' />
              <Skeleton className='rounded-[24px]' />
            </CallTiles>
            <CallPanels>
              <Skeleton className='h-72 rounded-panel @xl/facts:h-auto' />
              <Skeleton className='h-52 rounded-panel @xl/facts:h-auto' />
            </CallPanels>
          </>
        }
      />
    </CallFrame>
  );
}
