/** @module 책임: 판 머리 미리보기 route(`/preview/parts/panel-heading`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { PanelHeadingPreview } from './_components/panel-heading-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 판 머리' });

export default function PanelHeadingPreviewPage() {
  return <PanelHeadingPreview />;
}
