/** @module 책임: 펼침판 미리보기 화면들에 자리·크기 움직임 묶음(`layout`)을 올린다. 나머지 부품 미리보기는 가벼운 묶음을 그대로 쓴다(#1236). */
import type { ReactNode } from 'react';

import { MotionProvider } from '@/shared/ui/motion';

export default function ExpandBoardPreviewLayout({ children }: { readonly children: ReactNode }) {
  return <MotionProvider features='layout'>{children}</MotionProvider>;
}
