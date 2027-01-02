/**
 * @module 책임: 사업장 하나의 값을 숫자 하나나 짧은 말로 적는다. 목록의 값 열, 사업장별 표, 사업장 하나의 목록이 함께 쓴다. 숫자 곁에 글을 적을 폭이 없어, 무엇의
 * 값인지는 색과 범례가, 읽기 도구에는 숨은 글이 말한다.
 */
import { LockedPercent } from '@/entities/own-value/components/locked-percent';
import type { AbsentReason, OwnFace } from '@/entities/own-value/utils/own-value';
import { withoutPercent } from '@/shared/lib/number-format';

import { absentText } from '../_utils/absent-text';

export function ValueMark({
  face: { main, isEntered }
}: {
  readonly face: Pick<OwnFace, 'main' | 'isEntered'>;
}) {
  switch (main.kind) {
    case 'unknown':
      return '넣음';
    case 'value':
      return (
        <>
          <span className='sr-only'>{isEntered ? '넣음 ' : '추천 '}</span>
          {withoutPercent(main.percent)}
        </>
      );
    case 'absent':
      return <Absent reason={main.reason} />;
  }
}

function Absent({ reason }: { readonly reason: AbsentReason }) {
  switch (reason) {
    case 'outside-pass':
      return <LockedPercent spoken={absentText(reason)} />;
    case 'not-offered':
      return (
        <>
          <span aria-hidden>–</span>
          <span className='sr-only'>{absentText(reason)}</span>
        </>
      );
    default:
      return absentText(reason);
  }
}
