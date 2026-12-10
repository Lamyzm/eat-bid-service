/** @module 책임: 수집 관제 보드 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { CollectionScreenSkeleton } from './_components/collection-screen-skeleton';

export default function Loading() {
  return <CollectionScreenSkeleton />;
}
