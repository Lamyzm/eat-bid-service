/** @module 책임: 운영 설정 칸 하나의 틀(제목·입력·보이는 곳·미리보기·저장 단추와 결과 글)을 두 칸이 같은 꼴로 쓰게 한다(#401). */
'use client';

import { useId, type ReactNode } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

/** 저장 결과다. 실패 글은 state-words `cell.save-failed` 하나로 정해져 있어 따로 받지 않는다. */
export type PaneResult =
  | { readonly kind: 'done'; readonly text: string }
  | { readonly kind: 'failed' }
  | null;

interface SettingPaneProps {
  readonly title: string;
  readonly places: string;
  readonly preview: ReactNode;
  readonly saving: boolean;
  /** 다른 칸이 저장 중이다. 두 칸이 같은 설정을 통째로 바꾸므로 동시에 보내면 늦게 닿은 쪽이 앞 저장을 되돌린다. */
  readonly locked: boolean;
  readonly result: PaneResult;
  readonly onSubmit: () => void;
  readonly children: ReactNode;
}

export function SettingPane({
  title,
  places,
  preview,
  saving,
  locked,
  result,
  onSubmit,
  children
}: SettingPaneProps) {
  const id = useId();
  const failed = result?.kind === 'failed';
  return (
    <form
      aria-labelledby={`${id}-title`}
      noValidate
      className='grid gap-5 rounded-panel border border-border bg-card p-6'
      onSubmit={(event) => {
        event.preventDefault();
        if (locked) return;
        onSubmit();
      }}
    >
      <h2 id={`${id}-title`} className='text-body font-bold'>
        {title}
      </h2>
      <div className='grid gap-4'>{children}</div>
      <dl className='grid gap-3 text-label'>
        <div className='grid gap-1'>
          <dt className='font-semibold text-ink-3'>보이는 곳</dt>
          <dd className='text-ink-2'>{places}</dd>
        </div>
        <div className='grid gap-1'>
          <dt className='font-semibold text-ink-3'>미리보기</dt>
          <dd className='text-body font-semibold'>{preview}</dd>
        </div>
      </dl>
      <div className='flex flex-wrap items-center gap-3'>
        <LoadingButton
          type='submit'
          loading={saving}
          disabled={locked}
          loadingLabel='저장 중…'
          aria-describedby={failed ? `${id}-failed` : undefined}
        >
          {failed ? '다시 시도' : '저장'}
        </LoadingButton>
        {/* 두 자리는 비어 있어도 늘 둔다. 역할을 바꾸지 않아야 읽기 프로그램이 바뀐 글을 놓치지 않는다. */}
        <p id={`${id}-done`} role='status' className='text-label font-semibold'>
          {result?.kind === 'done' ? result.text : ''}
        </p>
        <p id={`${id}-failed`} role='alert' className='text-label font-semibold text-destructive'>
          {failed ? '저장하지 못했어요' : ''}
        </p>
      </div>
    </form>
  );
}
