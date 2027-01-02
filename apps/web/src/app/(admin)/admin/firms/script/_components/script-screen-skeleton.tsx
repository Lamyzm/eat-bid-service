/** @module 책임: 통화 대본을 읽는 동안 종이 두 쪽의 자리를 잡는다. 읽은 뒤의 화면과 같은 배치를 쓴다(#1693). */
import { Skeleton } from '@/shared/ui/skeleton';

import { Paper, Papers } from '../_sheet/components/paper';
import { ScriptFrame } from './script-frame';

const ACTIONS = (
  <>
    <Skeleton aria-hidden className='h-11 w-18 rounded-control' />
    <Skeleton aria-hidden className='h-11 w-14 rounded-control' />
  </>
);

export function ScriptScreenSkeleton() {
  return (
    <ScriptFrame titleId='call-script-title-loading' actions={ACTIONS}>
      <Papers>
        {['front', 'back'].map((side) => (
          <Paper key={side}>
            <div aria-hidden className='grid content-start gap-6'>
              <Skeleton className='h-10 w-1/3 rounded-chip' />
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className='h-16 rounded-chip' />
              ))}
            </div>
          </Paper>
        ))}
      </Papers>
    </ScriptFrame>
  );
}
