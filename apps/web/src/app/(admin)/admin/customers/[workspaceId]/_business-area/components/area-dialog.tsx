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
  AppDialog,
  AppDialogBody,
  AppDialogClose,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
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
    <AppDialog
      variant='long'
      open={open}
      onOpenChange={(next) => {
        // 보내는 동안은 닫지 않는다. 닫으면 저장하지 못한 것을 말할 자리가 없다.
        if (save.isPending) return;
        setOpen(next);
        if (!next) return;
        setQuery('');
        save.reset();
        form.reset({ picked: current });
      }}
      trigger={
        <Button
          variant='ghost'
          size='sm'
          className='-ml-4 justify-self-start text-brand-strong'
          aria-label={`${businessName} ${trigger}`}
        >
          {trigger}
        </Button>
      }
    >
      {/* 찾기 칸은 머리에 둔다 — 폼(<form>) 밖이라 Enter가 저장하지 않고, 목록을 내려도 칸이 제자리에 남는다. */}
      <AppDialogHeader className='gap-4'>
        <AppDialogTitle>{businessName} 넣을 지역</AppDialogTitle>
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
      </AppDialogHeader>
      <form.AppForm>
        {/* 폼은 자리를 차지하지 않는다(contents) — 본문과 바닥이 창의 세로 틀에 바로 걸려야 본문만 스크롤한다. */}
        <form.FormFrame blocked={save.isPending} className='contents'>
          <AppDialogBody>
            <form.AppField name='picked'>
              {(field) => {
                const chosen = field.state.value;
                const toggle = (area: EligibilityArea, checked: boolean) => {
                  // 저장되면 창이 닫힌다. 보내는 중에 고른 지역은 저장되지 않은 채 창과 함께 사라지므로 받지 않는다.
                  if (save.isPending) return;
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
          </AppDialogBody>
          <form.Subscribe selector={(state) => state.values.picked}>
            {(chosen) => (
              <AppDialogFooter
                message={
                  save.isError ? (
                    <p role='alert' className='text-label font-semibold text-danger'>
                      {SAVE_FAILED}
                    </p>
                  ) : null
                }
              >
                <AppDialogClose />
                <form.SubmitButton loading={save.isPending} disabled={sameAreas(chosen, current)}>
                  {/* 고른 것을 모두 빼고 저장하면 운영자 지역을 지운다. 그때만 단추가 그 일을 말한다. */}
                  {chosen.length === 0 && current.length > 0 ? '지역 지우기' : '저장'}
                </form.SubmitButton>
              </AppDialogFooter>
            )}
          </form.Subscribe>
        </form.FormFrame>
      </form.AppForm>
    </AppDialog>
  );
}
