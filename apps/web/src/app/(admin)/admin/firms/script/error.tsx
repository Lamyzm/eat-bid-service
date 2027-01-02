/** @module 책임: 통화 대본 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 다시 시도할 자리를 그린다(#1693). */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { ScriptFrame } from './_components/script-frame';

export default function CallScriptError({ retry }: { readonly retry: () => void }) {
  return (
    <ScriptFrame titleId='call-script-title-error'>
      <RouteFailure subject='통화 대본' retry={retry} />
    </ScriptFrame>
  );
}
