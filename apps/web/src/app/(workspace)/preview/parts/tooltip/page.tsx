/** @module 책임: 툴팁 미리보기 route(`/preview/parts/tooltip`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { TooltipPreview } from './_components/tooltip-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 툴팁' });

export default function TooltipPreviewPage() {
  return <TooltipPreview />;
}
