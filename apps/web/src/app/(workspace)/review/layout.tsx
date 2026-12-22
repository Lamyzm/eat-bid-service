/**
 * @module 책임: 성적 route에서 운영자의 '보여 주기' 상태를 주소 변경(기간·업체 바꾸기)에도 살아 있게 쥔다(#444). page 조각은 검색값이
 * 바뀌면 다시 마운트되므로 상태를 화면 안에 두면 기간 칸 하나에 꺼져 상대 앞에 운영 자리가 다시 뜬다.
 */
import type { ReactNode } from 'react';

import { PresentationScope } from '@/capabilities/operator-firm-review';

export default function ReviewLayout({ children }: { readonly children: ReactNode }) {
  return <PresentationScope>{children}</PresentationScope>;
}
