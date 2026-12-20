/**
 * @module 책임: 재설계 공용 부품 미리보기 route(`/preview/parts`)에서 미리보기 플래그를 보고(닫혔으면 없는 화면), 주소 상태를 읽는 부품 판을
 * 화면 안 nuqs 경계와 함께 올린다(#1177). 운영 배포에는 플래그가 없어 늘 없는 화면이다.
 */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { partsPreviewOpen } from '@/shared/lib/parts-preview';
import { MotionProvider } from '@/shared/ui/motion';
import { constructMetadata } from '@/shell/site/metadata';

import { PartsGallery } from './_gallery/components/parts-gallery';

export const metadata = constructMetadata({ title: '부품 미리보기' });

async function PartsPreviewGate({ searchParams }: PageProps<'/preview/parts'>) {
  // 플래그는 searchParams를 기다린 뒤(요청 시점)에 읽는다 — build 때 굳지 않고 서버 설정만으로 열고 닫는다(`firms/page.tsx`와 같은 꼴).
  await searchParams;
  if (!partsPreviewOpen()) notFound();
  return (
    <NuqsAdapter>
      <MotionProvider>
        <PartsGallery />
      </MotionProvider>
    </NuqsAdapter>
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function PartsPreviewPage(props: PageProps<'/preview/parts'>) {
  return (
    <Suspense fallback={null}>
      <PartsPreviewGate {...props} />
    </Suspense>
  );
}
