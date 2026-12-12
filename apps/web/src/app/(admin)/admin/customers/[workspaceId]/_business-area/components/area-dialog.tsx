/**
 * @module 책임: 사업장 하나의 넣을 지역을 eaT 참가제한지역 목록에서 고르고 통째로 저장하는 창을 그린다(#482). 고른 코드 그대로 저장한다 —
 * 시군구를 골라도 그 시도 전체를 저절로 더하지 않는다(김해시 제한 공고만 넣는 업체가 경남 전체 공고를 받게 되므로, #419). 고른 지역은
 * 폼 틀이 갖고(`use-area-form`), 찾기 칸은 폼 값이 아니라 폼 밖에 두고 체크박스의 Enter도 막는다 — 저장은 단추로만 한다(#884).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useId, useState } from 'react';

import type { EligibilityArea } from '@/api/eligibility-areas';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/shared/ui/dialog';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

import { useAreaCatalog } from '../hooks/use-area-catalog';
import { useAreaForm } from '../hooks/use-area-form';
import { areaName, qualifiedAreaName, sameAreas, toggleArea } from '../utils/present-area';
import { AreaCatalogList } from './area-catalog-list';

interface AreaDialogProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly businessName: string;
  /** 지금 운영자가 정한 지역이다. 처음 정하면 비어 있다. */
  readonly current: readonly EligibilityArea[];
  readonly trigger: string;
}

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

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
  const catalog = useAreaCatalog(open);
  const { form, save } = useAreaForm({
    workspaceId,
    registeredBusinessId,
    current,
    onSaved: () => setOpen(false)
  });
  const named = (area: EligibilityArea) =>
    catalog.kind === 'ready' ? qualifiedAreaName(area, catalog.index) : areaName(area);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setQuery('');
        save.reset();
        form.reset({ picked: current });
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
        <form.AppForm>
          {/* 폼은 자리를 차지하지 않는다(contents) — 창의 세로 간격이 칸마다 그대로 걸린다. */}
          <form.FormFrame blocked={save.isPending} className='contents'>
            <form.AppField name='picked'>
              {(field) => {
                const chosen = field.state.value;
                const toggle = (area: EligibilityArea, checked: boolean) => {
                  save.reset();
                  field.handleChange(toggleArea(chosen, area, checked));
                };
                return (
                  <>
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
                      <AreaCatalogList
                        catalog={catalog}
                        query={query}
                        chosen={chosen}
                        onToggle={toggle}
                      />
                    </div>
                  </>
                );
              }}
            </form.AppField>
            <form.Subscribe selector={(state) => state.values.picked}>
              {(chosen) => (
                <DialogFooter className='items-center'>
                  {save.isError ? (
                    <p role='alert' className='me-auto text-label font-semibold text-danger'>
                      {SAVE_FAILED}
                    </p>
                  ) : null}
                  <DialogClose render={<Button variant='outline' size='sm' />}>닫기</DialogClose>
                  <form.SubmitButton
                    size='sm'
                    loading={save.isPending}
                    disabled={sameAreas(chosen, current)}
                  >
                    {/* 고른 것을 모두 빼고 저장하면 운영자 지역을 지운다. 그때만 단추가 그 일을 말한다. */}
                    {chosen.length === 0 && current.length > 0 ? '지역 지우기' : '저장'}
                  </form.SubmitButton>
                </DialogFooter>
              )}
            </form.Subscribe>
          </form.FormFrame>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
