/** @module 책임: 투찰 기록과 그 뼈대가 함께 쓰는 화면 바탕과 칸을 놓는 자리를 그린다(ADR 0163). */
import type { ReactNode } from 'react';

import '../_record/components/record.css';

/** 큰 창에서는 다른 새 화면과 같은 창 크기 규칙(`styles/tokens/window-scale.css`)을 따른다. 이 화면에서 다른 화면으로 가는 길이 없어 표지를 떼지 않는다. */
export function RecordFrame({ children }: { readonly children: ReactNode }) {
  return (
    <main data-slot='firm-record' data-window-scale='on'>
      <div data-slot='record-tiles'>{children}</div>
    </main>
  );
}
