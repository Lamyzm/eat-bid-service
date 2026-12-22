/** @module 책임: 빈 상태·대기 상태 미리보기 route(`/preview/parts/empty-state`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { EmptyStatePreview } from './_components/empty-state-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 빈 상태' });

export default function EmptyStatePreviewPage() {
  return <EmptyStatePreview />;
}
