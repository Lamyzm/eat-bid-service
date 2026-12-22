/** @module 책임: 숫자 카드 미리보기 route(`/preview/parts/stat-cards`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { StatCardsPreview } from './_components/stat-cards-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 숫자 카드' });

export default function StatCardsPreviewPage() {
  return <StatCardsPreview />;
}
