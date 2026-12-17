/**
 * @module 책임: 고른 사업장의 큰 값 아래 `이번 달 선정` 한 줄(모델 이름과 이유)과 접힌 `모델 N개 · 최근 6개월` 목록(모델마다 이름·설명·이 공고
 * 값·성적)을 그린다(ADR 0124, 방향 A — 확장 패널 B안과 같은 문법).
 *
 * 목록은 고르는 자리가 아니다(사장님 결정 4). 줄에 단추를 두지 않고, 순서는 서버가 보낸 등록부 순서 그대로다.
 */
'use client';

import { VALUE_MODEL_SELECTED_LABEL } from '@eatbid/state-words';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Icons } from '@/shared/ui/icons';

import type { RailModels } from '../utils/value-rail-view';

export function ValueModels({ models }: { readonly models: RailModels }) {
  return (
    <div className='grid gap-2'>
      <div className='grid gap-0.5 rounded-control bg-surface px-3 py-2'>
        <p className='text-table text-ink-1'>
          <span className='text-ink-3'>{VALUE_MODEL_SELECTED_LABEL}</span>{' '}
          <span className='font-semibold'>{models.selectedName}</span>
        </p>
        <p className='text-table break-keep text-pretty text-ink-2'>{models.reasonText}</p>
      </div>
      <Collapsible className='grid gap-1'>
        <CollapsibleTrigger className='group flex h-row w-full items-center justify-between rounded-row px-1 text-label font-semibold text-ink-1 hover:bg-press focus-visible:outline-2 focus-visible:outline-brand'>
          {models.summaryText}
          <Icons.chevronDown
            aria-hidden
            className='size-4 text-ink-3 transition-transform group-data-panel-open:rotate-180'
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <p className='px-1 pb-2 text-table text-ink-3'>{models.basisText}</p>
          <ul className='grid gap-2 px-1 pb-1'>
            {models.lines.map((line) => (
              <li key={line.modelId} className='grid gap-0.5'>
                <p className='flex min-w-0 items-baseline gap-2 text-label'>
                  <span className='font-semibold text-ink-1'>{line.name}</span>
                  {line.selected ? (
                    <span className='text-brand-strong'>{VALUE_MODEL_SELECTED_LABEL}</span>
                  ) : null}
                  <span className='ms-auto font-semibold text-ink-1 tabular-nums'>
                    {line.valueText ?? (
                      <span className='font-normal text-ink-3'>
                        <span aria-hidden='true'>–</span>
                        <span className='sr-only'>이 공고 값 없음</span>
                      </span>
                    )}
                  </span>
                </p>
                {line.description === '' ? null : (
                  <p className='text-table text-ink-2'>{line.description}</p>
                )}
                <p className='text-table text-ink-2 tabular-nums'>{line.winsText}</p>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
