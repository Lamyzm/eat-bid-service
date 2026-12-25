/** @module 책임: 이용 신청 상태 route의 최초 진입 동안 실제 화면과 같은 골격만 보여 준다. */
import { ReceivedScreenSkeleton } from './_components/received-screen-skeleton';

export default function Loading() {
  return <ReceivedScreenSkeleton />;
}
