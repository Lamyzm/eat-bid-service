/** @module 책임: 칩 펼침 미리보기 route(`/preview/parts/chip-select`)의 탭 제목과 화면을 둔다. 문은 윗 layout이 맡는다(#1177). */
import { constructMetadata } from '@/shell/site/metadata';

import { ChipSelectPreview } from './_components/chip-select-preview';

export const metadata = constructMetadata({ title: '부품 미리보기 · 칩 펼침' });

export default function ChipSelectPreviewPage() {
  return <ChipSelectPreview />;
}
