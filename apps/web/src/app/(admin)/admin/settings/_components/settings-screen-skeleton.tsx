/** @module 책임: 운영 설정 화면을 불러오는 동안 같은 틀·같은 두 칸 자리에 뼈대를 그린다(#401). */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

const TITLE_ID = 'admin-settings-loading-title';

export function SettingsScreenSkeleton() {
  return (
    <PageFrame width='narrow' labelledBy={TITLE_ID} slot='admin-settings'>
      <PageHeader id={TITLE_ID} title='설정' />
      <div role='status' className='grid max-w-read gap-6' aria-busy='true'>
        <span className='sr-only'>불러오는 중이에요</span>
        <Skeleton className='h-80 rounded-panel' />
        <Skeleton className='h-120 rounded-panel' />
      </div>
    </PageFrame>
  );
}
