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
import { useClickGuard } from '@/shared/lib/use-click-guard';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { useClearPhone, useSetPhone } from '../hooks/use-firm';
import { useReplacementFocus } from '../hooks/use-replacement-focus';
import type { PhoneSearch as Search } from '../utils/phone-search';
import { phoneSourceText } from '../utils/phone-source';
import { PhoneClearConfirm } from './phone-clear-confirm';
import { PhoneForm } from './phone-form';
import { MapLink, PhoneSearch } from './phone-search';

const TOAST = 'operator-firm-phone';
const SAVE_FAILED = customerStateCopy('cell.save-failed').title;
const NOT_SAVED = '다른 담당자가 번호를 먼저 바꿔서 저장하지 못했어요';
const NOT_CLEARED = '다른 담당자가 번호를 먼저 바꿔서 지우지 못했어요';

type Phone = NonNullable<OperatorCallFirm['phone']>;

interface PhonePanelProps {
  readonly supplierPartyId: string;
  readonly phone: Phone | null;
  readonly search: Search;
}

export function PhonePanel({ supplierPartyId, phone: latest, search }: PhonePanelProps) {
  const id = useId();
  const save = useSetPhone(supplierPartyId);
  const clear = useClearPhone(supplierPartyId);
  /** 적기 시작할 때의 번호다. 적지 않으면 null이다. 적는 사이 다른 운영자가 번호를 바꿔도 칸과 적던 글이 사라지지 않는다. */
  const [draftOf, setDraftOf] = useState<{ readonly phone: Phone | null } | null>(null);
  const { phone } = draftOf ?? { phone: latest };
  const changedElsewhere = latest?.updatedAt !== phone?.updatedAt;
  const [asking, setAsking] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const justTold = useClickGuard();
  const busy = save.isPending || clear.isPending;
  const showing = phone === null ? 'new' : draftOf === null ? 'number' : 'edit';
  const { replacement, expectChange, forgetChange } = useReplacementFocus(showing);
  const show = (editing: boolean) => {
    expectChange();
    setDraftOf(editing ? { phone } : null);
  };
  const seenUpdatedAt = latest?.updatedAt ?? null;
  const settle = (notWritten: string) => ({
    onSuccess: ({ kind }: { readonly kind: 'written' | 'changed-meanwhile' }) => {
      if (kind === 'written') return setDraftOf(null);
      // 적던 번호는 그대로 둔다. 판이 지금 번호를 알리고, 다시 누르면 그 번호를 보고 덮는 것이 된다.
      forgetChange();
      justTold.start();
      notifyFailure(notWritten, { id: TOAST });
    },
    onError: forgetChange
  });

  // `번호 적기`를 눌러 온 사람은 바로 번호를 적는다.
  useEffect(() => {
    if (window.location.hash !== `#${FIRM_PHONE_ANCHOR}`) return;
    panel.current?.querySelector('input')?.focus();
  }, []);

  const [map] = search.maps;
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
            {map === undefined ? null : <MapLink href={map.href}>{map.name}</MapLink>}
          </div>
        </>
      ) : (
        <>
          <PhoneSearch search={search} />
          {changedElsewhere && !busy ? <PhoneElsewhere phone={latest} /> : null}
          <PhoneForm
            // 번호를 지우면 빈 칸에서 다시 시작한다.
            key={showing}
            phone={phone}
            numberRef={replacement}
            saving={save.isPending}
            blocked={busy}
            onEdit={() => setDraftOf((started) => started ?? { phone })}
            onSubmit={(next) => {
              // 알림이 뜨자마자 이어 누른 Enter는 그 번호를 보고 누른 것이 아니다.
              if (justTold.covers({ timeStamp: performance.now() })) return;
              clear.reset();
              expectChange();
              save.mutate({ phone: next, seenUpdatedAt }, settle(NOT_SAVED));
            }}
          />
        </>
      )}
      {save.isError || clear.isError ? (
        <p role='alert' className='text-label text-danger'>
          {SAVE_FAILED}
        </p>
      ) : null}
      {showing === 'edit' || changedElsewhere ? (
        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='ghost'
            disabled={busy}
            onClick={() => {
              save.reset();
              clear.reset();
              show(false);
            }}
          >
            그대로 두기
          </Button>
          {phone === null ? null : (
            <LoadingButton
              variant='ghost'
              className='text-ink-2'
              loading={clear.isPending}
              disabled={save.isPending}
              onClick={() => setAsking(true)}
            >
              번호 지우기
            </LoadingButton>
          )}
        </div>
      ) : null}
      {phone === null ? null : (
        <PhoneClearConfirm
          open={asking}
          phoneNumber={phone.phoneNumber}
          onClose={() => setAsking(false)}
          onClear={() => {
            setAsking(false);
            save.reset();
            expectChange();
            clear.mutate({ seenUpdatedAt }, settle(NOT_CLEARED));
          }}
        />
      )}
    </section>
  );
}

/** 지금 적는 번호를 저장하면 이 번호를 덮는다. */
function PhoneElsewhere({ phone }: { readonly phone: Phone | null }) {
  return (
    <p role='status' className='text-control text-caution'>
      {phone === null ? (
        '다른 곳에서 번호를 지웠어요'
      ) : (
        <>
          다른 곳에서 먼저 저장한 번호{' '}
          <span className='inline-block font-semibold tabular-nums'>{phone.phoneNumber}</span>
        </>
      )}
    </p>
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
