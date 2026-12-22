/**
 * @module 책임: 부품 미리보기 화면들의 문 — 요청 시점에 여는 조건(`partsPreviewOpen`)을 보고 닫혔으면 없는 화면(404)으로, 열렸으면 화면 안
 * 주소 상태(nuqs)와 움직임(Motion) 경계를 올린다(#1177).
 */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { partsPreviewOpen } from '@/shared/lib/parts-preview';
import { MotionProvider } from '@/shared/ui/motion';

/** 주소·쿠키를 읽지 않는 화면이라 build가 미리 그리려 한다. 여는 조건이 서버 설정이라 요청 시점으로 고정한 뒤에 본다. */
export async function PreviewGate({ children }: { readonly children: ReactNode }) {
  await connection();
  if (!partsPreviewOpen()) notFound();
  return (
    <NuqsAdapter>
      <MotionProvider>{children}</MotionProvider>
    </NuqsAdapter>
  );
}
