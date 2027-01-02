/**
 * @module 책임: 업체 한 곳 화면의 전화번호 판을 그린다. 출처마다의 번호 칸과, 네 곳에 없을 때만 여는 `다른 곳에서 찾은 번호` 폼을 둔다(admin-ia spec §1.4, #1685).
 */
'use client';

import { useId } from 'react';

import type { OperatorFirmPhonesV1Response } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';

import { useFirmPhones } from '../hooks/use-firm-phones';
import { useOtherPhone } from '../hooks/use-other-phone';
import { usePhoneCommands } from '../hooks/use-phone-commands';
import { usePhoneDrafts } from '../hooks/use-phone-drafts';
import type { PhoneLinks } from '../utils/phone-links';
import { presentPhones } from '../utils/present-phones';
import { OtherPhoneForm } from './other-phone-form';
import { PhoneCells, PhoneCellsSkeleton } from './phone-cells';

interface PhonePanelProps {
  readonly supplierPartyId: string;
  readonly name: string;
  /** 서버가 함께 읽은 칸이다. 읽지 못했으면 null이고 판이 다시 읽는다. */
  readonly initialPhones: OperatorFirmPhonesV1Response | null;
  readonly links: PhoneLinks;
}

/** 제목 아래에 선을 긋고, 넓은 화면에서는 네 칸이 한 줄에 선다. */
const CELLS = 'border-t border-line @6xl/phones:grid-cols-4';

export function PhonePanel({ supplierPartyId, name, initialPhones, links }: PhonePanelProps) {
  const titleId = useId();
  const state = useFirmPhones(supplierPartyId, initialPhones);
  const commands = usePhoneCommands({ supplierPartyId, name });
  const drafts = usePhoneDrafts();
  const other = useOtherPhone(state.kind === 'ready' ? state.entries : null, commands);
  const adding = other.sources !== null;
  return (
    <section
      aria-labelledby={titleId}
      className='@container/phones overflow-hidden rounded-panel bg-panel text-body'
    >
      <div className='flex min-h-13 flex-wrap items-center justify-between gap-x-3 px-4 py-1.5'>
        <h2 id={titleId} className='font-bold'>
          전화번호
        </h2>
        {other.canToggle ? (
          <Button
            ref={adding ? undefined : other.replacement}
            variant='ghost'
            size='sm'
            className='-me-4 text-ink-2'
            disabled={commands.sending !== null}
            focusableWhenDisabled
            onClick={other.toggle}
          >
            {adding ? '그대로 두기' : '다른 곳에서 찾은 번호 적기'}
          </Button>
        ) : null}
      </div>
      {state.kind === 'reading' ? <PhoneCellsSkeleton className={CELLS} /> : null}
      {state.kind === 'failed' ? (
        <div className='border-t border-line p-4'>
          <ReadFailure subject='번호' onRetry={state.retry} retrying={state.retrying} />
        </div>
      ) : null}
      {state.kind === 'ready' ? (
        <PhoneCells
          cells={presentPhones(state.entries, links)}
          commands={commands}
          drafts={drafts}
          className={CELLS}
        />
      ) : null}
      {other.sources === null ? null : (
        <OtherPhoneForm
          sources={other.sources}
          numberRef={other.replacement}
          saving={commands.sending?.action === 'save'}
          blocked={commands.sending !== null}
          failed={commands.failed !== null}
          onSubmit={other.save}
        />
      )}
    </section>
  );
}
