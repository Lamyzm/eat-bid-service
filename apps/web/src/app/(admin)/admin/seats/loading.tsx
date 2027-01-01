/** @module 책임: 자리 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { SeatsScreenSkeleton } from './_components/seats-screen-skeleton';

export default function Loading() {
  return <SeatsScreenSkeleton />;
}
