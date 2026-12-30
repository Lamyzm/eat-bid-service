/**
 * @module 책임: 위 머리 오른쪽 계정 자리의 얼굴(동그라미 머리글자·이름)을 소유해 메뉴 단추와 대기 자리가 같은 모양을 쓰게 한다.
 */
import type { ReactNode } from 'react';

import { IconAlertTriangle, IconUserCircle } from '@/shared/ui/workspace-icons';

// 메뉴 링크와 같은 높이·글자로 서되, 동그라미가 왼쪽 여백을 대신한다. `aria-current`는 값까지 적는다(Tailwind 단축 함정).
export const ACCOUNT_TRIGGER =
  'h-11 justify-start gap-2 rounded-control pr-3 pl-1.5 text-body font-semibold text-ink-2 hover:bg-press hover:text-ink-1 aria-[current=page]:bg-press aria-[current=page]:font-bold aria-[current=page]:text-ink-1 aria-[current=page]:hover:bg-line';

interface AccountSlotFaceProps {
  /** 동그라미 안 한 글자다. 활성 세션의 사업장 이름 첫 글자이고, 없으면 사람 모양을 그린다. */
  readonly initial?: string;
  readonly label: string;
  /** 로그인 자체가 불가능한 배포에서만 켠다. 조회 실패와 달리 사용자가 지금 할 수 있는 일이 없다. */
  readonly alert?: boolean;
  /** 동그라미 오른쪽 위에 얹는 점이다(`SetupDot`). */
  readonly mark?: ReactNode;
}

export function AccountSlotFace({ initial, label, alert = false, mark }: AccountSlotFaceProps) {
  return (
    <>
      <span className='relative shrink-0'>
        <span
          aria-hidden
          className='grid size-8 place-items-center rounded-full bg-brand-weak text-label font-bold text-brand-strong [&_svg]:size-5'
        >
          {alert ? <IconAlertTriangle /> : (initial ?? <IconUserCircle />)}
        </span>
        {mark}
      </span>
      <span className='truncate'>{label}</span>
    </>
  );
}
