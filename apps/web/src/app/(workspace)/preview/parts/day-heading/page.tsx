/** @module 책임: 날짜 머리 미리보기 route(`/preview/parts/day-heading`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { DayHeadingPreview } from './_components/day-heading-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 날짜 머리' });

export default function DayHeadingPreviewPage() {
  return <DayHeadingPreview />;
}
