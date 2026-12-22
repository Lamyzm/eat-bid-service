/** @module 책임: 사업장 고르기 미리보기 route(`/preview/parts/business-picker`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { BusinessPickerPreview } from './_components/business-picker-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 사업장 고르기' });

export default function BusinessPickerPreviewPage() {
  return <BusinessPickerPreview />;
}
