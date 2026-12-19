/** @module 책임: 공고 지도 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { NoticeMapFrame } from './_components/notice-map-frame';

export default function NoticeMapError({ retry }: { readonly retry: () => void }) {
  return (
    <NoticeMapFrame>
      <RouteFailure subject='공고 지도' retry={retry} />
    </NoticeMapFrame>
  );
}
