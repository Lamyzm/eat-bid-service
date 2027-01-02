/** @module 책임: 통화 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { CallScreenSkeleton } from './_components/call-screen-skeleton';

export default function Loading() {
  return <CallScreenSkeleton />;
}
