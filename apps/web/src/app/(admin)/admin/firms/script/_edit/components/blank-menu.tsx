/** @module 책임: 대본의 글 안에 업체마다 바뀌는 빈자리를 골라 넣는 메뉴를 그린다. 괄호와 이름을 손으로 적다 틀리지 않게 한다(#1693). */
'use client';

import { useRef, type RefObject } from 'react';

import { operatorCallScriptLimits } from '@/api/operator-calls';
import {
  blankToken,
  SCRIPT_BLANKS,
  type ScriptBlank
} from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { buttonVariants } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/shared/ui/dropdown-menu';
import { Icons } from '@/shared/ui/icons';
import { notifyFailure } from '@/shared/ui/notify';

import { insertText } from '../utils/script-draft';

interface BlankMenuProps {
  /** 낭독기가 어느 글에 넣는지 알 수 있게 단추 이름에 붙인다. */
  readonly itemName: string;
  readonly target: RefObject<HTMLTextAreaElement | null>;
  readonly onChange: (text: string) => void;
}

export function BlankMenu({ itemName, target, onChange }: BlankMenuProps) {
  const caret = useRef<number | null>(null);
  const insert = (blank: ScriptBlank) => {
    const area = target.current;
    if (area === null) return;
    const at = { start: area.selectionStart, end: area.selectionEnd };
    const inserted = insertText(area.value, at, blankToken(blank), operatorCallScriptLimits.text);
    if (inserted === null) {
      notifyFailure(`${operatorCallScriptLimits.text}자를 넘어 업체 정보를 넣지 못했어요`);
      return;
    }
    onChange(inserted.text);
    caret.current = inserted.caret;
  };
  // 값이 바뀌고 초점이 돌아오면 브라우저가 적던 자리를 잃는다. 메뉴가 다 닫힌 뒤에 넣은 글 바로 뒤로 옮긴다.
  const writeOn = () => {
    if (caret.current === null) return;
    target.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  };
  return (
    <DropdownMenu
      onOpenChangeComplete={(open) => {
        if (!open) writeOn();
      }}
    >
      <DropdownMenuTrigger
        aria-label={`${itemName}에 업체 정보 넣기`}
        className={buttonVariants({
          variant: 'outline',
          className: 'h-11 border-line bg-panel text-control hover:bg-surface'
        })}
      >
        업체 정보 넣기
        <Icons.chevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-56' finalFocus={target}>
        {SCRIPT_BLANKS.map((blank) => (
          <DropdownMenuItem
            key={blank}
            className='min-h-11 text-control'
            onClick={() => insert(blank)}
          >
            {blank}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
