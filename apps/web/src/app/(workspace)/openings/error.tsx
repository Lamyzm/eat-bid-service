/** @module 책임: 전국 개찰 route 오류에서 내부 정보를 숨기고, 같은 화면 틀 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { OpeningsFrame } from './_components/openings-frame';
import { PlainHeading } from './_components/plain-heading';

export default function OpeningsError({ retry }: { readonly retry: () => void }) {
  return (
    <OpeningsFrame heading={<PlainHeading />}>
      <RouteFailure subject='개찰 결과' retry={retry} />
    </OpeningsFrame>
  );
}
