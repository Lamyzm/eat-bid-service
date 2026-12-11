/**
 * @module 책임: 업체의 `영업 안 함` 판 — 지금 값(꺼짐·켜짐과 사유), 켤 때 사유 한 줄(필수)과 끄기, 바꾼 기록 — 을 그린다(admin-ia spec §1.4,
 * README §5.4). 켜면 서버가 같은 거래로 다시 연락할 날을 비우고, 연락 기록 판은 켜진 동안 날 칸을 두지 않는다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useRef, useState } from 'react';

import { operatorFirmDeclineReasonMaxLength, type OperatorFirmDeclineChange } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';

import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { useSetDecline } from '../hooks/use-firm';
import { declineChangeText, declineStanding } from '../utils/present-firm';

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;
const WRITE_REASON = '사유를 적어 주세요';

interface DeclinePanelProps {
  readonly supplierPartyId: string;
  readonly changes: readonly OperatorFirmDeclineChange[];
  readonly today: Temporal.PlainDate;
}

export function DeclinePanel({ supplierPartyId, changes, today }: DeclinePanelProps) {
  const id = useId();
  const standing = declineStanding(changes);
  const save = useSetDecline(supplierPartyId);
  const [writing, setWriting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonMissing, setReasonMissing] = useState(false);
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
    setWriting(false);
    setReason('');
    setReasonMissing(false);
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className='grid gap-2.5 rounded-panel bg-panel px-3.5 py-4 text-body'
    >
      <div className='flex items-center justify-between gap-3'>
        <h2 id={`${id}-title`} className='font-bold'>
          영업 안 함
          {standing.kind === 'on' ? (
            <span className='ms-2 text-ink-1'>켜짐</span>
          ) : (
            <span className='ms-2 font-normal text-ink-3'>꺼짐</span>
          )}
        </h2>
        {standing.kind === 'on' ? (
          <LoadingButton
            ref={head}
            variant='outline'
            size='sm'
            loading={save.isPending}
            aria-label='영업 안 함 끄기'
            onClick={() => {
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
            }}
          >
            끄기
          </LoadingButton>
        ) : writing ? null : (
          <Button
            ref={head}
            variant='outline'
            size='sm'
            aria-label='영업 안 함 켜기'
            onClick={() => setWriting(true)}
          >
            켜기
          </Button>
        )}
      </div>
      {standing.kind === 'on' ? (
        <p className='text-ink-2'>
          {standing.reason}
          <span className='ms-2 text-label text-ink-3 tabular-nums'>
            {momentText(standing.since, today)}부터
          </span>
        </p>
      ) : null}
      {standing.kind === 'off' && writing ? (
        <form
          aria-label='영업 안 함 켜기'
          className='grid gap-2'
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            const trimmed = reason.trim();
            setReasonMissing(trimmed === '');
            if (trimmed === '') return;
            save.mutate({ declined: true, reason: trimmed }, { onSuccess: close });
          }}
        >
          <Label htmlFor={`${id}-reason`} className='text-label text-ink-2'>
            사유
          </Label>
          <Input
            id={`${id}-reason`}
            autoFocus
            value={reason}
            maxLength={operatorFirmDeclineReasonMaxLength}
            placeholder='예: 거래처가 정해져 있다고 하심'
            aria-invalid={reasonMissing || undefined}
            aria-describedby={reasonMissing ? `${id}-reason-missing` : undefined}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonMissing(false);
            }}
          />
          {reasonMissing ? (
            <p id={`${id}-reason-missing`} role='alert' className='text-label text-danger'>
              {WRITE_REASON}
            </p>
          ) : null}
          <div className='flex flex-wrap gap-2'>
            <LoadingButton type='submit' variant='outline' size='sm' loading={save.isPending}>
              켜기
            </LoadingButton>
            <Button type='button' variant='ghost' size='sm' onClick={close}>
              그대로 두기
            </Button>
          </div>
        </form>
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
