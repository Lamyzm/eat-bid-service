/**
 * @module 책임: 넣을 공고의 제목(읽기 도구용), 사업장 고르기, 수집 늦음 표지, 이용권 띠의 자리를 정한다. 사업장 고르기와 표지는 넓은 창에서 위 머리의 찾기 곁에 서서
 * 판이 머리 바로 아래에서 시작한다. 좁은 창에서는 사업장을 목록 위의 파란 칸(`PhoneHead`)이 고르므로 표지만 판 위에 선다.
 */
import type { ReactNode } from 'react';

import { DockSlot, HeaderSlot } from '@/shared/ui/workspace-dock-slots';

export function NoticeHeaderRow({
  late = null,
  picker,
  pass = null
}: {
  /** 수집이 늦을 때만 있다. 좁은 창에서도 숨지 않는다. */
  readonly late?: ReactNode;
  readonly picker?: ReactNode;
  /** 이용권이 없는 계정의 띠다. 있을 때만 판 위에 선다. */
  readonly pass?: ReactNode;
}) {
  return (
    <>
      <h1 className='sr-only'>넣을 공고</h1>
      {late === null ? null : <DockSlot slot='header-notice'>{late}</DockSlot>}
      <HeaderSlot>
        <div className='flex h-10 items-center justify-end'>{picker}</div>
      </HeaderSlot>
      {late === null ? null : (
        <div className='flex shrink-0 justify-end pb-2.5 lg:hidden'>{late}</div>
      )}
      {pass === null ? null : <div className='shrink-0 pb-2.5'>{pass}</div>}
    </>
  );
}
