/** @module 책임: 운영 설정 칸 하나의 틀(제목·입력·보이는 곳·미리보기·저장 단추와 결과 글)을 두 칸이 같은 꼴로 쓰게 한다(#401). */
'use client';

import { useId, type ReactNode } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

export type PaneMessage = { readonly tone: 'done' | 'error'; readonly text: string } | null;

interface SettingPaneProps {
  readonly title: string;
  readonly places: string;
  readonly preview: ReactNode;
  readonly saving: boolean;
  readonly message: PaneMessage;
  readonly onSubmit: () => void;
  readonly children: ReactNode;
}

export function SettingPane({
  title,
  places,
  preview,
  saving,
  message,
  onSubmit,
  children
}: SettingPaneProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <form
      aria-labelledby={`${id}-title`}
      noValidate
      className='grid gap-5 rounded-panel border border-border bg-card p-6'
      onSubmit={(event) => {
        event.preventDefault();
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
          loadingLabel='저장 중…'
          aria-describedby={message === null ? undefined : messageId}
        >
          저장
        </LoadingButton>
        {/* 결과 글은 비어 있어도 자리를 두어 저장 뒤 읽기 프로그램이 바뀐 글을 읽게 한다. */}
        <p
          id={messageId}
          role={message?.tone === 'error' ? 'alert' : 'status'}
          className={
            message?.tone === 'error'
              ? 'text-label font-semibold text-destructive'
              : 'text-label font-semibold'
          }
        >
          {message?.text ?? ''}
        </p>
      </div>
    </form>
  );
}
