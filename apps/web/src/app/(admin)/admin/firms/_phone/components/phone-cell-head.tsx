/** @module 책임: 번호 칸의 머리에 그곳의 이름, 지우기, 고치기, 그곳을 여는 링크를 한 줄로 그린다(#1685). */
import { cn } from '@/shared/lib/cn';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { PhoneCellControl } from '../hooks/use-phone-cell';
import type { PhoneCell } from '../utils/present-phones';

const HEAD_BUTTON = { variant: 'chip', size: 'chip' } as const;
/** 머리 단추는 낮게 그리고 누르는 자리만 위아래로 넓힌다. */
const TALLER_TARGET = 'relative after:absolute after:inset-x-0 after:-inset-y-1.5';

interface PhoneCellHeadProps {
  readonly cell: PhoneCell;
  readonly control: PhoneCellControl;
  readonly onClear: () => void;
}

export function PhoneCellHead({ cell, control, onClear }: PhoneCellHeadProps) {
  const { name, href, writable } = cell;
  const { saved, writing, replacement, sending, blocked, edit, cancel } = control;
  const chosen = saved?.chosen ?? false;
  // 고른 칸의 옅은 파란 바탕에서는 머리 단추의 회색이 묻힌다.
  const headButton = cn(TALLER_TARGET, chosen && 'bg-panel');
  return (
    <div className='flex h-chip items-center gap-1'>
      <p className='min-w-0 flex-1 truncate text-control font-bold'>{name}</p>
      {saved !== null && (writing || writable === null) ? (
        <LoadingButton
          {...HEAD_BUTTON}
          // 서버만 적는 칸에는 고치기가 없어, 고른 뒤의 초점을 이 단추가 받는다.
          ref={writable === null && chosen ? replacement : undefined}
          className={headButton}
          aria-label={`${name} 번호 지우기`}
          loading={sending === 'remove'}
          disabled={blocked}
          focusableWhenDisabled
          onClick={onClear}
        >
          지우기
        </LoadingButton>
      ) : null}
      {saved === null || writable === null ? null : (
        <Button
          {...HEAD_BUTTON}
          ref={chosen && !writing ? replacement : undefined}
          className={headButton}
          aria-label={writing ? `${name} 번호 그대로 두기` : `${name} 번호 고치기`}
          disabled={blocked}
          focusableWhenDisabled
          onClick={writing ? cancel : edit}
        >
          {writing ? '그대로 두기' : '고치기'}
        </Button>
      )}
      {href === null ? null : (
        <a
          href={href}
          target='_blank'
          rel='noopener noreferrer'
          className={cn(
            buttonVariants(HEAD_BUTTON),
            headButton,
            // 좁은 칸에서 머리 단추 셋이 서면 이름이 잘린다. 고치기를 누르기 전에는 늘 있다.
            saved !== null && writing && '@max-3xs/cell:hidden'
          )}
        >
          <span className='sr-only'>{name}에서 이 업체 </span>열기
          <Icons.externalLink aria-hidden />
          <span className='sr-only'>(새 창)</span>
        </a>
      )}
    </div>
  );
}
