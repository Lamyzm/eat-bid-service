/** @module 책임: 내 계정 탭 route 오류에서 내부 정보를 숨기고, layout의 틀·탭 줄 아래에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

export default function AccountError({ retry }: { readonly retry: () => void }) {
  return <RouteFailure subject='내 계정' retry={retry} />;
}
