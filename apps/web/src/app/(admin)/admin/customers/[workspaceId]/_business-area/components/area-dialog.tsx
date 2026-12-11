/**
 * @module 책임: 사업장 하나의 넣을 지역을 eaT 참가제한지역 목록에서 고르고 통째로 저장하는 창을 그린다(#482). 고른 코드 그대로 저장한다 —
 * 시군구를 골라도 그 시도 전체를 저절로 더하지 않는다(김해시 제한 공고만 넣는 업체가 경남 전체 공고를 받게 되므로, #419).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import type { EligibilityArea } from '@/api/eligibility-areas';
import { operatorQueryKeys, setOperatorBusinessAreas } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/shared/ui/dialog';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAreaCatalog } from '../hooks/use-area-catalog';
import { areaName, filterGroups, qualifiedAreaName } from '../utils/present-area';

interface AreaDialogProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly businessName: string;
  /** 지금 운영자가 정한 지역이다. 처음 정하면 비어 있다. */
  readonly current: readonly EligibilityArea[];
  readonly trigger: string;
}

const NO_MATCH = customerStateCopy('block.empty.area-search').title;
const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

/** 줄 전체가 label이라 글자를 눌러도 켜진다(공통 Checkbox가 정한 꼴). */
function AreaOption({
  area,
  checked,
  onToggle,
  head = false
}: {
  readonly area: EligibilityArea;
  readonly checked: boolean;
  readonly onToggle: (area: EligibilityArea, checked: boolean) => void;
  readonly head?: boolean;
}) {
  return (
    <li>
      <Label
        className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control px-2 py-2 text-body hover:bg-press ${head ? 'font-semibold' : 'font-normal'}`}
      >
        <Checkbox checked={checked} onCheckedChange={(next) => onToggle(area, next)} />
        {areaName(area)}
      </Label>
    </li>
  );
}

export function AreaDialog({
  workspaceId,
  registeredBusinessId,
  businessName,
  current,
  trigger
}: AreaDialogProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ReadonlyMap<string, EligibilityArea>>(new Map());
  const client = useQueryClient();
  const catalog = useAreaCatalog(open);
  const save = useMutation({
    mutationFn: (codeValueIds: readonly string[]) =>
      setOperatorBusinessAreas(workspaceId, registeredBusinessId, codeValueIds),
    onSuccess: async (response) => {
      client.setQueryData(operatorQueryKeys.customerBusinessAreas(workspaceId), response);
      // 바꾼 지역은 고객 변경 이력 판에 한 줄로 남는다(#689). 창을 닫는 일은 그 다시 읽기를 기다리지 않는다.
      void client.invalidateQueries({ queryKey: operatorQueryKeys.customerChanges(workspaceId) });
      await client.invalidateQueries({ queryKey: operatorQueryKeys.businessAreas() });
      setOpen(false);
    }
  });

  const toggle = (area: EligibilityArea, checked: boolean) => {
    save.reset();
    setPicked((before) => {
      const next = new Map(before);
      if (checked) next.set(area.codeValueId, area);
      else next.delete(area.codeValueId);
      return next;
    });
  };
  const chosen = [...picked.values()];
  const named = (area: EligibilityArea) =>
    catalog.kind === 'ready' ? qualifiedAreaName(area, catalog.index) : areaName(area);
  // 바뀐 것이 없으면 저장하지 않는다 — 같은 지역을 다시 저장하면 정한 시각만 바뀐다.
  const unchanged =
    chosen.length === current.length && current.every((area) => picked.has(area.codeValueId));
  // 고른 것을 모두 빼고 저장하면 운영자 지역을 지운다. 그때만 단추가 그 일을 말한다.
  const saveLabel = chosen.length === 0 && current.length > 0 ? '지역 지우기' : '저장';

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setQuery('');
        save.reset();
        setPicked(new Map(current.map((area) => [area.codeValueId, area])));
      }}
    >
      <DialogTrigger
        render={<Button variant='ghost' size='sm' className='text-brand-strong' />}
        aria-label={`${businessName} ${trigger}`}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent className='gap-4 sm:max-w-read'>
        <DialogHeader>
          <DialogTitle className='text-title font-bold'>{businessName} 넣을 지역</DialogTitle>
        </DialogHeader>
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-find`} className='text-label text-ink-2'>
            참가제한지역 찾기
          </Label>
          <Input
            id={`${id}-find`}
            type='search'
            value={query}
            autoComplete='off'
            spellCheck={false}
            placeholder='김해…'
            onChange={(event) => setQuery(event.target.value)}
            className='h-10 text-body'
          />
        </div>
        <div
          aria-labelledby={`${id}-picked`}
          role='group'
          className='flex min-h-10 flex-wrap items-center gap-1.5'
        >
          <span id={`${id}-picked`} className='text-label text-ink-3 tabular-nums'>
            지역 {chosen.length}곳
          </span>
          {chosen.map((area) => (
            <Button
              key={area.codeValueId}
              variant='outline'
              size='sm'
              onClick={() => toggle(area, false)}
              aria-label={`${named(area)} 지우기`}
            >
              {named(area)}
              <Icons.close aria-hidden className='size-4 text-ink-3' />
            </Button>
          ))}
        </div>
        <div
          aria-busy={catalog.kind === 'reading'}
          className='max-h-[min(50vh,24rem)] overflow-y-auto overscroll-contain rounded-control border border-line'
        >
          {catalog.kind === 'reading' ? (
            <div className='grid gap-2 p-3'>
              <Skeleton className='h-6 w-40' />
              <Skeleton className='h-6 w-full' />
              <Skeleton className='h-6 w-full' />
            </div>
          ) : catalog.kind === 'failed' ? (
            <div className='p-3'>
              <ReadFailure subject='지역 목록' onRetry={catalog.retry} />
            </div>
          ) : (
            <AreaGroups
              groups={filterGroups(catalog.groups, query)}
              picked={picked}
              onToggle={toggle}
            />
          )}
        </div>
        <DialogFooter className='items-center'>
          {save.isError ? (
            <p role='alert' className='me-auto text-label font-semibold text-danger'>
              {SAVE_FAILED}
            </p>
          ) : null}
          <DialogClose render={<Button variant='outline' size='sm' />}>닫기</DialogClose>
          <LoadingButton
            size='sm'
            loading={save.isPending}
            disabled={unchanged}
            onClick={() => save.mutate(chosen.map((area) => area.codeValueId))}
          >
            {saveLabel}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 시도 묶음마다 `… 전체` 줄을 머리로 따로 두고 시군구를 그 아래에 둔다. `전체`는 그 시도 전체 제한 공고 한 코드이지 시도의 모든 공고가
 * 아니다 — 시군구와 같은 줄에 섞어 두면 "이것 하나면 다 된다"로 읽힌다.
 */
function AreaGroups({
  groups,
  picked,
  onToggle
}: {
  readonly groups: ReturnType<typeof filterGroups>;
  readonly picked: ReadonlyMap<string, EligibilityArea>;
  readonly onToggle: (area: EligibilityArea, checked: boolean) => void;
}) {
  if (groups.length === 0) return <p className='px-3 py-4 text-body text-ink-3'>{NO_MATCH}</p>;
  return groups.map((group) => (
    <div
      key={group.all.codeValueId}
      role='group'
      aria-label={areaName(group.all)}
      className='border-b border-line px-1.5 py-1.5 last:border-b-0'
    >
      <ul className='grid gap-0.5'>
        <AreaOption
          area={group.all}
          checked={picked.has(group.all.codeValueId)}
          onToggle={onToggle}
          head
        />
      </ul>
      {group.parts.length === 0 ? null : (
        <ul className='grid gap-0.5 ps-7 sm:grid-cols-2'>
          {group.parts.map((area) => (
            <AreaOption
              key={area.codeValueId}
              area={area}
              checked={picked.has(area.codeValueId)}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </div>
  ));
}
