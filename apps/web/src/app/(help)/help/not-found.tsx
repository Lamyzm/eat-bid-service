/** @module 책임: 이 route에서 찾지 못한 주소를 공개 셸 본문 가운데의 `page.not-found` 한 덩이로 그린다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

export default function RouteNotFound() {
  return (
    <div className='grid place-items-center py-24'>
      <NotFoundState />
    </div>
  );
}
