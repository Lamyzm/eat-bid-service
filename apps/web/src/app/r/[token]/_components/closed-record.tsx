/** @module 책임: 없거나 끄거나 기한이 지난 링크를 연 사람에게 같은 안내 한 장을 보인다(ADR 0163). 셋을 가르지 않아 있었던 링크인지 드러나지 않는다. */
import { StatePage } from '@/shared/ui/state-page';

export function ClosedRecord() {
  return (
    <main className='grid min-h-svh place-items-center'>
      <StatePage
        art='not-found'
        title='지금은 볼 수 없는 링크예요'
        detail={['링크를 보낸 담당자에게 새 링크를 요청해 주세요.']}
      />
    </main>
  );
}
