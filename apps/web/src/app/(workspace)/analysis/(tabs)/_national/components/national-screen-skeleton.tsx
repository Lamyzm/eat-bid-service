/**
 * @module 책임: 전국 탭을 처음 여는 동안 실제 화면과 같은 자리(머리 줄·머리 판·지도·시도·시군구 판)를 같은 판 꼴로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import './national-screen.css';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function NationalScreenSkeleton() {
  return (
    <>
      <AnalysisHead current='national' />
      <div className='national-frame' aria-hidden>
        <div className='national-board'>
          <div className='national-head rounded-panel bg-card px-5 py-4'>
            <Skeleton className='h-14 w-48' />
          </div>
          <div className='national-map rounded-panel bg-card p-5'>
            <Skeleton className='h-96 w-full' />
          </div>
          {['national-sido', 'national-sgg'].map((area) => (
            <div key={area} className={`${area} grid gap-1 rounded-panel bg-card p-4`}>
              {ROWS.map((index) => (
                <Skeleton key={index} className='h-9 w-full' />
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
