/** @module 책임: 고객에게 보일 운영자 전화번호 칸의 입력·꼴 판정·저장 명령과 결과 글을 소유한다(ADR 0089 결정 7, 사용자 결정 D). */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { putOperatorContactSetting, type OperatorContactSettingV1Response } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

import { phoneDraft } from '../utils/contact-form';
import { SettingPane, type PaneMessage } from './setting-pane';

interface PhonePaneProps {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}

export function PhonePane({ saved, onSaved }: PhonePaneProps) {
  const id = useId();
  const [text, setText] = useState(saved.contact.phoneNumber ?? '');
  const [message, setMessage] = useState<PaneMessage>(null);
  const draft = phoneDraft(text);
  const invalid = draft.kind === 'invalid' && message?.tone === 'error';

  const save = useMutation({
    mutationFn: (phoneNumber: string | null) =>
      // 계좌는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber, bankAccount: saved.contact.bankAccount }),
    onSuccess: (next) => {
      onSaved(next);
      setText(next.contact.phoneNumber ?? '');
      setMessage({
        tone: 'done',
        text: next.contact.phoneNumber === null ? '전화번호를 지웠어요.' : '저장했어요.'
      });
    },
    onError: () =>
      setMessage({ tone: 'error', text: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' })
  });

  const preview =
    draft.kind === 'valid' ? (
      <span className='inline-flex items-center gap-1.5'>
        <Icons.phone aria-hidden className='size-4 text-ink-3' />
        문의 <span className='tabular-nums'>{draft.value}</span>
      </span>
    ) : (
      <span className='text-ink-3'>보이지 않음</span>
    );

  return (
    <SettingPane
      title='고객에게 보이는 연락처'
      places='입금 확인 전 · 이용권 만료 · 만료일 칩(연장 문의) · 다른 계정 · 투찰 기록 못 찾음'
      preview={preview}
      saving={save.isPending}
      message={message}
      onSubmit={() => {
        if (draft.kind === 'invalid') {
          setMessage({ tone: 'error', text: '전화번호를 010-1234-5678처럼 적어 주세요.' });
          return;
        }
        setMessage(null);
        save.mutate(draft.kind === 'valid' ? draft.value : null);
      }}
    >
      <div className='grid gap-1.5'>
        <Label htmlFor={`${id}-phone`}>전화번호</Label>
        <Input
          id={`${id}-phone`}
          name='phoneNumber'
          type='tel'
          inputMode='tel'
          autoComplete='off'
          spellCheck={false}
          placeholder='010-0000-0000'
          className='max-w-80 tabular-nums'
          value={text}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setText(event.target.value);
            if (message !== null) setMessage(null);
          }}
        />
      </div>
    </SettingPane>
  );
}
