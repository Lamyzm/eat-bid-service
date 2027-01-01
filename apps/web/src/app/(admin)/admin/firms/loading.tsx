/** @module 책임: 업체 찾기 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { FirmsScreenSkeleton } from './_components/firms-screen-skeleton';

export default function Loading() {
  return <FirmsScreenSkeleton />;
}
