/** @module 책임: 고객 한 명 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { CustomerScreenSkeleton } from './_components/customer-screen-skeleton';

export default function Loading() {
  return <CustomerScreenSkeleton />;
}
