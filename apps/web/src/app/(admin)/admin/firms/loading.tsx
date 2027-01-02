/** @module 책임: 전화할 곳 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { CallListScreenSkeleton } from './_components/call-list-skeleton';

export default function Loading() {
  return <CallListScreenSkeleton />;
}
