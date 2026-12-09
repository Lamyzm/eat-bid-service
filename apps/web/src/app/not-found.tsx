/** @module 책임: 존재하지 않는 route로 들어온 요청을 화면 가운데의 `page.not-found` 한 덩이로 그린다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

export default function NotFound() {
  return (
    <main className='grid min-h-svh place-items-center'>
      <NotFoundState />
    </main>
  );
}
