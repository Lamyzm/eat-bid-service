/**
 * @module 책임: 심화 분석 탭들과 그 뼈대·오류가 함께 서는 판 꼴 틀과 화면 제목을 소유한다. 탭을 옮겨도 틀이 그대로라 위 머리가 판 꼴
 * 자리에 머문다.
 */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

const TITLE_ID = 'analysis-title';

// 머리 줄(탭·도구)은 틀이 아니라 화면이 그린다 — 도구 줄의 기간 칸 숫자(바꾸면 남는 건수)와 사업장 고르기가 그 탭이 읽은 자료에서
// 나와서다(09 §9.9의 layout 도구 자리를 화면 머리로 옮긴 까닭).
export default function AnalysisLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='analysis' className='gap-4'>
      {/* 화면 제목은 위 머리 메뉴 `심화 분석`과 같아 눈에는 두지 않는다(시안). sr-only는 절대 위치라 틀의 줄 간격을 먹지 않는다. */}
      <h1 id={TITLE_ID} className='sr-only'>
        심화 분석
      </h1>
      {/* 기간·사업장·시도 고름이 주소에 산다. 두 탭과 뼈대·오류가 같은 adapter 아래에 선다. */}
      <NuqsAdapter>{children}</NuqsAdapter>
    </PageFrame>
  );
}
