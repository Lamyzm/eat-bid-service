/** @module 책임: 학교 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { SchoolFrame, SchoolTitle } from './_components/school-frame';

export default function SchoolError({ retry }: { readonly retry: () => void }) {
  return (
    <SchoolFrame heading={<SchoolTitle>학교</SchoolTitle>}>
      <RouteFailure subject='학교' retry={retry} />
    </SchoolFrame>
  );
}
