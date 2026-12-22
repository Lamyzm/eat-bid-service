/**
 * @module 책임: 부품 미리보기 route 묶음(`/preview/parts/**`) 전체를 한 문(`PreviewGate`) 안에 둔다. 문이 닫히면 목록과 부품 화면 모두 없는
 * 화면이다(#1177). 메뉴·찾기·sitemap 어디에서도 이 주소로 가는 링크를 두지 않는다.
 */
import { Suspense, type ReactNode } from 'react';

import { PreviewGate } from './_components/preview-gate';

export default function PartsPreviewLayout({ children }: { readonly children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <PreviewGate>{children}</PreviewGate>
    </Suspense>
  );
}
