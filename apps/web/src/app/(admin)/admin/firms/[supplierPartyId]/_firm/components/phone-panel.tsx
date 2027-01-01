/**
 * @module 책임: 운영자가 적는 업체 전화번호 판을 그린다. 번호가 있으면 번호와 출처를, 없거나 고치는 중이면 적는 폼을 보인다(admin-ia spec §1.4, #1689).
 * 지금 번호 하나만 두고 이력은 없다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useEffect, useId, useRef, useState } from 'react';

import type { OperatorCallFirm } from '@/api/operator-calls';
import { FIRM_PHONE_ANCHOR } from '@/routing/admin';
import { dateText } from '@/shared/lib/kst-text';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useClearPhone, useSetPhone } from '../hooks/use-firm';
import { useReplacementFocus } from '../hooks/use-replacement-focus';
import { phoneSourceText } from '../utils/phone-source';
import { PhoneForm } from './phone-form';

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

type Phone = NonNullable<OperatorCallFirm['phone']>;

interface PhonePanelProps {
  readonly supplierPartyId: string;
  readonly phone: Phone | null;
  /** 상호를 모르는 업체는 찾을 말이 없어 null이다. */
  readonly mapHref: string | null;
}

export function PhonePanel({ supplierPartyId, phone, mapHref }: PhonePanelProps) {
  const id = useId();
  const save = useSetPhone(supplierPartyId);
  const clear = useClearPhone(supplierPartyId);
  const [editing, setEditing] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const busy = save.isPending || clear.isPending;
  const showing = phone === null ? 'new' : editing ? 'edit' : 'number';
  const { replacement, expectChange, forgetChange } = useReplacementFocus(showing);
  const show = (next: boolean) => {
    expectChange();
    setEditing(next);
  };
  const settle = { onSuccess: () => setEditing(false), onError: forgetChange };

  // `번호 적기`를 눌러 온 사람은 바로 번호를 적는다.
  useEffect(() => {
    if (window.location.hash !== `#${FIRM_PHONE_ANCHOR}`) return;
    panel.current?.querySelector('input')?.focus();
  }, []);

  const map = mapHref === null ? null : <MapLink href={mapHref} />;
  return (
    <section
      ref={panel}
      id={FIRM_PHONE_ANCHOR}
      aria-labelledby={`${id}-title`}
      className='grid scroll-mt-20 content-start gap-3 rounded-panel bg-panel px-4 py-4 text-body'
    >
      <h2 id={`${id}-title`} className='font-bold'>
        전화번호
      </h2>
      {phone !== null && showing === 'number' ? (
        <>
          <div className='grid gap-1'>
            <p className='text-stat-name font-extrabold tracking-tight tabular-nums'>
              {phone.phoneNumber}
            </p>
            <PhoneOrigin phone={phone} />
          </div>
          <div className='grid grid-cols-2 gap-2'>
            <Button ref={replacement} variant='outline' onClick={() => show(true)}>
              번호 고치기
            </Button>
            {map}
          </div>
        </>
      ) : (
        <PhoneForm
          // 번호를 지우면 빈 칸에서 다시 시작한다.
          key={showing}
          phone={phone}
          numberRef={replacement}
          saving={save.isPending}
          blocked={busy}
          onSubmit={(next) => {
            clear.reset();
            expectChange();
            save.mutate(next, settle);
          }}
          beside={map}
        />
      )}
      {save.isError || clear.isError ? (
        <p role='alert' className='text-label text-danger'>
          {SAVE_FAILED}
        </p>
      ) : null}
      {showing === 'edit' ? (
        <div className='grid grid-cols-2 gap-2'>
          <Button variant='ghost' disabled={busy} onClick={() => show(false)}>
            그대로 두기
          </Button>
          <LoadingButton
            variant='ghost'
            className='text-ink-2'
            loading={clear.isPending}
            disabled={save.isPending}
            onClick={() => {
              save.reset();
              expectChange();
              clear.mutate(undefined, settle);
            }}
          >
            번호 지우기
          </LoadingButton>
        </div>
      ) : null}
    </section>
  );
}

/** 상대가 어디서 번호를 알았는지 물으면 답할 말이다. 출처를 함께 적기 전의 번호에는 없다. */
function PhoneOrigin({ phone }: { readonly phone: Phone }) {
  return (
    <p className='flex flex-wrap gap-x-3 text-control text-ink-2'>
      <span>
        번호 출처{' '}
        <span className='font-semibold text-ink-1'>
          {phone.source === null ? '적지 않음' : phoneSourceText(phone.source)}
        </span>
      </span>
      {phone.confirmedOn === null ? null : (
        <span className='tabular-nums'>{dateText(phone.confirmedOn)} 확인</span>
      )}
    </p>
  );
}

function MapLink({ href }: { readonly href: string }) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className={buttonVariants({ variant: 'outline' })}
    >
      네이버 지도
      <Icons.externalLink aria-hidden className='size-3.5' />
      <span className='sr-only'>(새 창)</span>
    </a>
  );
}
