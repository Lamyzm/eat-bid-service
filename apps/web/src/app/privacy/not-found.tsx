/** @module 책임: 이 route에서 찾지 못한 주소를 화면 가운데의 `page.not-found` 한 덩이로 그린다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

export default function RouteNotFound() {
  return (
    <main className='grid min-h-svh place-items-center'>
      <NotFoundState />
    </main>
  );
}
