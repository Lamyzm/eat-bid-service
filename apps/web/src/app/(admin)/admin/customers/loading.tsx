/** @module 책임: 고객 목록 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { CustomersScreenSkeleton } from './_components/customers-screen-skeleton';

export default function Loading() {
  return <CustomersScreenSkeleton />;
}
