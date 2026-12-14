/**
 * @module 책임: 값 칸의 짧은 표시(`–`·`전국 값`·`값 안 받는 곳 N곳`)에 까닭 한 줄을 붙인다 — 마우스는 팁으로, 낭독은 숨은 글로 같은 글을 읽는다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

interface ReasonTipProps {
  readonly reason: string;
  readonly className?: string;
  readonly children: ReactNode;
}

const LINE_BREAK = '\n';

export function ReasonTip({ reason, className, children }: ReasonTipProps) {
  return (
    <Tooltip>
      {/* 초점을 받지 않는 글이다. 까닭은 숨은 글로 늘 읽히고 팁은 마우스 쓰는 사람을 위한 같은 글이다(`title`만으로 두지 않는다). */}
      <TooltipTrigger render={<span />} className={cn('cursor-default', className)}>
        {children}
        {/* 팁은 줄마다 한 사업장이지만 숨은 글에서 줄바꿈은 공백이 되어 문장이 붙는다. 쉼표로 가른다. */}
        <span className='sr-only'> ({reason.replaceAll(LINE_BREAK, ', ')})</span>
      </TooltipTrigger>
      <TooltipContent variant='kit' side='top' className='whitespace-pre-line'>
        {reason}
      </TooltipContent>
    </Tooltip>
  );
}
