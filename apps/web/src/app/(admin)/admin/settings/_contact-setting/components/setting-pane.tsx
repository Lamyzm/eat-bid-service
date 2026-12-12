/** @module 책임: 운영 설정 칸 하나의 틀(제목·입력·미리보기·저장 단추와 결과 글)을 두 칸이 같은 꼴로 쓰게 한다(#401). */
'use client';

import { useId, type ComponentProps, type ComponentType, type ReactNode } from 'react';

import type { LoadingButtonProps } from '@/shared/ui/loading-button';

/** 저장 결과다. 실패 글은 state-words `cell.save-failed` 하나로 정해져 있어 따로 받지 않는다. */
export type PaneResult =
  | { readonly kind: 'done'; readonly text: string }
  | { readonly kind: 'failed' }
  | null;

/**
 * 칸이 만든 `useAppForm`에서 이 틀이 쓰는 부품만이다. 두 칸의 폼 값 꼴이 달라 폼 전체 타입을 받지 않고, 틀·제출 단추만 받아
 * 같은 꼴로 그린다.
 */
export interface PaneForm {
  readonly AppForm: ComponentType<{ readonly children?: ReactNode }>;
  readonly FormFrame: ComponentType<
    Pick<ComponentProps<'form'>, 'aria-labelledby' | 'className' | 'children'>
  >;
  readonly SubmitButton: ComponentType<Omit<LoadingButtonProps, 'type'>>;
}

interface SettingPaneProps {
  readonly form: PaneForm;
  readonly title: string;
  /** 칸이 비었거나 틀렸으면 null이다 — 미리보기 자리는 빈칸으로 남는다. */
  readonly preview: ReactNode;
  readonly saving: boolean;
  /** 다른 칸이 저장 중이다. 두 칸이 같은 설정을 통째로 바꾸므로 동시에 보내면 늦게 닿은 쪽이 앞 저장을 되돌린다. */
  readonly locked: boolean;
  readonly result: PaneResult;
  readonly children: ReactNode;
}

export function SettingPane({
  form,
  title,
  preview,
  saving,
  locked,
  result,
  children
}: SettingPaneProps) {
  const id = useId();
  const failed = result?.kind === 'failed';
  return (
    <form.AppForm>
      <form.FormFrame
        aria-labelledby={`${id}-title`}
        className='grid gap-5 rounded-panel border border-border bg-card p-6'
      >
        <h2 id={`${id}-title`} className='text-body font-bold'>
          {title}
        </h2>
        <div className='grid gap-4'>{children}</div>
        <dl className='grid gap-3 text-label'>
          <div className='grid gap-1'>
            <dt className='font-semibold text-ink-3'>미리보기</dt>
            <dd className='flex min-h-lh items-center text-body font-semibold'>{preview}</dd>
          </div>
        </dl>
        <div className='flex flex-wrap items-center gap-3'>
          <form.SubmitButton
            loading={saving}
            disabled={locked}
            loadingLabel='저장 중…'
            aria-describedby={failed ? `${id}-failed` : undefined}
          >
            {failed ? '다시 시도' : '저장'}
          </form.SubmitButton>
          {/* 두 자리는 비어 있어도 늘 둔다. 역할을 바꾸지 않아야 읽기 프로그램이 바뀐 글을 놓치지 않는다. */}
          <p id={`${id}-done`} role='status' className='text-label font-semibold'>
            {result?.kind === 'done' ? result.text : ''}
          </p>
          <p id={`${id}-failed`} role='alert' className='text-label font-semibold text-destructive'>
            {failed ? '저장하지 못했어요' : ''}
          </p>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
