/**
 * @module 책임: 검색 입력·목록·그룹·빈 결과로 이루어진 명령 목록 primitive를 dialog 형태까지 포함해 제공한다. 찾기 칸은 명령 창의 옛 꼴과,
 * 재설계 고르기 펼침의 두 꼴(줄 머리 `line`·테두리 칸 `box`, 시안 `1797778559-692d`)을 가진다(#1177).
 */
'use client';

import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';

import { cn } from '@/shared/lib/cn';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/shared/ui/dialog';
import { InputGroup, InputGroupAddon } from '@/shared/ui/input-group';
import { IconSearch, IconCheck } from '@tabler/icons-react';

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot='command'
      className={cn(
        'flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground',
        className
      )}
      {...props}
    />
  );
}

function CommandDialog({
  title = 'Command Palette',
  description = 'Search for a command to run...',
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, 'children'> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className='sr-only'>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn('top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0', className)}
        showCloseButton={showCloseButton}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

/**
 * 재설계 고르기 펼침의 찾기 칸 두 꼴이다. `line`은 펼침 맨 위 44 줄(아래 선, 홈·결과 사업장 고르기 `.fpk-s`), `box`는 머리 아래 40 테두리
 * 칸(공고 상세 펼침 한 꼴 `.pp-s`)이다. 글자는 단추·펼침 줄과 같은 15이고 돋보기는 앞에 선다.
 */
const KIT_INPUT_LOOK = {
  line: {
    wrapper: 'border-b border-line',
    group: 'h-11 rounded-none border-0 px-3'
  },
  box: {
    wrapper: 'px-2 pt-2',
    group:
      'h-10 rounded-cta border border-line px-3 has-[[data-slot=command-input]:focus-visible]:border-brand'
  }
} as const;

function CommandInput({
  className,
  look,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
  readonly look?: keyof typeof KIT_INPUT_LOOK;
}) {
  if (look !== undefined) {
    const kit = KIT_INPUT_LOOK[look];
    return (
      <div data-slot='command-input-wrapper' className={kit.wrapper}>
        <div data-slot='command-input-field' className={cn('flex items-center gap-2', kit.group)}>
          <IconSearch aria-hidden className='size-4 shrink-0 text-ink-3' />
          <CommandPrimitive.Input
            data-slot='command-input'
            className={cn(
              'h-full w-full min-w-0 bg-transparent text-control text-ink-1 outline-hidden placeholder:text-ink-3',
              className
            )}
            {...props}
          />
        </div>
      </div>
    );
  }
  return (
    <div data-slot='command-input-wrapper' className='p-1 pb-0'>
      <InputGroup className='h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-2!'>
        <CommandPrimitive.Input
          data-slot='command-input'
          className={cn(
            'w-full text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50',
            className
          )}
          {...props}
        />
        <InputGroupAddon>
          <IconSearch className='size-4 shrink-0 opacity-50' />
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot='command-list'
      className={cn(
        'no-scrollbar max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-none',
        className
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot='command-empty'
      className={cn('py-6 text-center text-sm', className)}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot='command-group'
      className={cn(
        'overflow-hidden p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground',
        className
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot='command-separator'
      className={cn('-mx-1 h-px bg-border', className)}
      {...props}
    />
  );
}

function CommandItem({
  className,
  children,
  indicator = true,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item> & {
  /**
   * 끝의 체크 표시다. 고른 표시를 줄 안에 따로 그리는 목록(재설계 고르기의 앞 네모 체크·끝 동그라미 체크)은 끈다 — 두 표시가 함께 서면
   * 같은 줄에 체크가 둘이 된다.
   */
  readonly indicator?: boolean;
}) {
  return (
    <CommandPrimitive.Item
      data-slot='command-item'
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:bg-muted data-selected:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-selected:*:[svg]:text-foreground",
        className
      )}
      {...props}
    >
      {children}
      {indicator ? (
        <IconCheck className='ml-auto opacity-0 [:where([data-slot=command-item]):has([data-slot=command-shortcut])_&]:hidden group-data-[checked=true]/command-item:opacity-100' />
      ) : null}
    </CommandPrimitive.Item>
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot='command-shortcut'
      className={cn(
        'ml-auto text-xs tracking-widest text-muted-foreground group-data-selected/command-item:text-foreground',
        className
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator
};
