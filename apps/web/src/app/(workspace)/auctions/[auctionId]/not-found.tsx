/** @module 책임: 유효하지 않거나 없는 공고 id에서 화면과 같은 틀로 404를 보인다. */
import { EmptyState } from '@/shared/ui/empty-state';

import { DetailFrame } from './_components/detail-frame';

export default function AuctionNotFound() {
  return (
    <DetailFrame title='공고를 찾을 수 없어요'>
      <EmptyState size='page' title='주소의 공고 번호를 확인해 주세요.' />
    </DetailFrame>
  );
}
