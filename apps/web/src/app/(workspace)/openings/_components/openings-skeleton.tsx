/** @module 책임: 전국 개찰을 읽는 동안의 화면이다. 제목 줄의 화살표와 단추 묶음이 다 읽은 뒤와 같은 자리에 서고, 그림 자리에는 빈 상자를 둔다. */
import { customerStateCopy } from '@eatbid/state-words';

import { MultiBusinessPickerSkeleton } from '@/entities/business-picker/components/multi-business-picker';
import { Skeleton } from '@/shared/ui/skeleton';

import { HeadingLayout } from './heading-layout';
import { DayStage, OpeningsFrame } from './openings-frame';
import { StageMessage } from './stage-message';

export function OpeningsSkeleton() {
  return (
    <OpeningsFrame
      heading={
        <HeadingLayout
          dates={
            <>
              <h1 className='sr-only'>전국 개찰</h1>
              <Skeleton className='mx-9 h-7 w-46 rounded-chip' />
            </>
          }
          area={<Skeleton className='h-11 w-81 max-w-full rounded-control' />}
          who={<Skeleton className='h-11 w-53.5 rounded-control' />}
          picker={<MultiBusinessPickerSkeleton mode='account' />}
        />
      }
    >
      <WaitingStage />
    </OpeningsFrame>
  );
}

/** 날짜를 고를 목록조차 아직 없을 때의 그림 자리다. */
export function WaitingStage() {
  return (
    <>
      <DayStage pane='picture' busy>
        <div data-slot='day-blank' />
        <StageMessage text={customerStateCopy('loading').title} />
      </DayStage>
      <div className='h-18 shrink-0 short:h-17' />
    </>
  );
}
