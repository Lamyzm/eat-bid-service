/**
 * @module 책임: 업체의 `영업 안 함` 판 — 지금 값(꺼짐·켜짐과 사유), 켤 때 사유 한 줄(필수)과 끄기, 바꾼 기록 — 을 그린다(admin-ia spec §1.4,
 * README §5.4). 켜면 서버가 같은 거래로 다시 연락할 날을 비우고, 연락 기록 판은 켜진 동안 날 칸을 두지 않는다. 사유 폼의 값·오류는
 * TanStack Form(`useAppForm`)이 소유한다(ADR 0023).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useRef, useState } from 'react';

import { operatorFirmDeclineReasonMaxLength, type OperatorFirmDeclineChange } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { useAppForm } from '@/shared/ui/form';
import { LoadingButton } from '@/shared/ui/loading-button';

import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { useSetDecline } from '../hooks/use-firm';
import {
  declineChangeText,
  declinePanelMode,
  declineStanding,
  type DeclinePanelMode
} from '../utils/present-firm';

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;
const WRITE_REASON = '사유를 적어 주세요';

interface DeclinePanelProps {
  readonly supplierPartyId: string;
  readonly changes: readonly OperatorFirmDeclineChange[];
  readonly today: Temporal.PlainDate;
}

export function DeclinePanel({ supplierPartyId, changes, today }: DeclinePanelProps) {
  const id = useId();
  const save = useSetDecline(supplierPartyId);
  const [writing, setWriting] = useState(false);
  const mode = declinePanelMode(declineStanding(changes), writing);
  const [showHistory, setShowHistory] = useState(false);
  // 켜고 끄거나 사유 칸을 닫으면 누른 단추가 사라지고 판 머리에 다른 단추가 선다. 새로 선 단추로 초점을 옮긴다.
  const moved = useRef(false);
  const head = (node: HTMLButtonElement | null) => {
    if (node === null || !moved.current) return;
    moved.current = false;
    node.focus();
  };
  const close = () => {
    moved.current = true;
    // 사유 폼은 닫히면 사라지므로 적던 사유와 오류도 함께 버려진다.
    setWriting(false);
  };
  const turnOff = () => {
    // 캐시를 고쳐 쓴 렌더에서 새 단추가 서므로 누르는 때 표시한다. 실패하면 단추가 그대로라 거둔다.
    moved.current = true;
    save.mutate(
      { declined: false },
      {
        onError: () => {
          moved.current = false;
        }
      }
    );
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className='grid gap-2.5 rounded-panel bg-panel px-3.5 py-4 text-body'
    >
      <div className='flex items-center justify-between gap-3'>
        <h2 id={`${id}-title`} className='font-bold'>
          영업 안 함
          {mode.kind === 'on' ? (
            <span className='ms-2 text-ink-1'>켜짐</span>
          ) : (
            <span className='ms-2 font-normal text-ink-3'>꺼짐</span>
          )}
        </h2>
        <DeclineHeadAction
          mode={mode}
          buttonRef={head}
          pending={save.isPending}
          onTurnOff={turnOff}
          onStartWriting={() => setWriting(true)}
        />
      </div>
      {mode.kind === 'on' ? (
        <p className='text-ink-2'>
          {mode.reason}
          <span className='ms-2 text-label text-ink-3 tabular-nums'>
            {momentText(mode.since, today)}부터
          </span>
        </p>
      ) : null}
      {mode.kind === 'writing' ? (
        <DeclineReasonForm
          pending={save.isPending}
          onClose={close}
          onSubmit={(reason) => save.mutate({ declined: true, reason }, { onSuccess: close })}
        />
      ) : null}
      {save.isError ? (
        <p role='alert' className='text-label text-danger'>
          {SAVE_FAILED}
        </p>
      ) : null}
      {changes.length === 0 ? null : (
        <div className='border-t border-line pt-2'>
          <Button
            variant='ghost'
            size='sm'
            className='text-ink-2'
            aria-expanded={showHistory}
            aria-controls={showHistory ? `${id}-history` : undefined}
            onClick={() => setShowHistory((shown) => !shown)}
          >
            바꾼 기록 {changes.length}건
          </Button>
          {showHistory ? (
            <ul id={`${id}-history`} className='grid gap-1 pt-1'>
              {changes.map((change, index) => (
                <li
                  key={`${change.changedAt}-${index}`}
                  className='text-label text-ink-3 tabular-nums'
                >
                  {declineChangeText(change, today)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

interface DeclineHeadActionProps {
  readonly mode: DeclinePanelMode;
  /** 켜고 끄거나 사유 칸을 닫은 뒤 새로 선 단추로 초점을 옮기는 ref다. */
  readonly buttonRef: (node: HTMLButtonElement | null) => void;
  readonly pending: boolean;
  readonly onTurnOff: () => void;
  readonly onStartWriting: () => void;
}

/** 판 머리 오른쪽 단추다. 사유를 적는 동안에는 폼이 켜기·그대로 두기를 가지므로 머리에는 단추가 없다. */
function DeclineHeadAction({
  mode,
  buttonRef,
  pending,
  onTurnOff,
  onStartWriting
}: DeclineHeadActionProps) {
  switch (mode.kind) {
    case 'on':
      return (
        <LoadingButton
          ref={buttonRef}
          variant='outline'
          size='sm'
          loading={pending}
          aria-label='영업 안 함 끄기'
          onClick={onTurnOff}
        >
          끄기
        </LoadingButton>
      );
    case 'off':
      return (
        <Button
          ref={buttonRef}
          variant='outline'
          size='sm'
          aria-label='영업 안 함 켜기'
          onClick={onStartWriting}
        >
          켜기
        </Button>
      );
    case 'writing':
      return null;
  }
}

interface DeclineReasonFormProps {
  readonly pending: boolean;
  /** 앞뒤 빈칸을 덜어 낸, 비어 있지 않은 사유를 받는다. */
  readonly onSubmit: (reason: string) => void;
  readonly onClose: () => void;
}

/** 켤 때 적는 사유 한 줄 폼이다. 사유 값과 `사유를 적어 주세요` 오류는 이 폼(TanStack Form)이 소유한다. */
function DeclineReasonForm({ pending, onSubmit, onClose }: DeclineReasonFormProps) {
  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: ({ value }) => onSubmit(value.reason.trim())
  });

  return (
    <form.AppForm>
      <form.FormFrame blocked={pending} aria-label='영업 안 함 켜기' className='grid gap-2'>
        <form.AppField
          name='reason'
          validators={{
            onSubmit: ({ value }) => (value.trim() === '' ? WRITE_REASON : undefined)
          }}
        >
          {(field) => (
            <field.TextField
              label='사유'
              labelClassName='text-label text-ink-2'
              autoFocus
              maxLength={operatorFirmDeclineReasonMaxLength}
              placeholder='예: 거래처가 정해져 있다고 하심'
            />
          )}
        </form.AppField>
        <div className='flex flex-wrap gap-2'>
          <form.SubmitButton variant='outline' size='sm' loading={pending}>
            켜기
          </form.SubmitButton>
          <Button type='button' variant='ghost' size='sm' onClick={onClose}>
            그대로 두기
          </Button>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
