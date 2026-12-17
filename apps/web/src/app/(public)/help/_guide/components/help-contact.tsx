/**
 * @module 책임: 도움말의 `문의` 묶음과 글마다 맨 아래 문의 줄을 공개 사업자 정보(`shell/site/business-info`)에서 그린다.
 *
 * 상담 시간은 전화를 받는 시간이라(PDR-0017 결정 6) 번호가 없으면 시간만 홀로 그리지 않는다. 번호가 `null`이면 문의 묶음도 글 아래
 * 줄도 그리지 않고, 바닥글의 "입력 필요"도 빌려 쓰지 않는다 — 공개 전 조건(onboarding spec §6)이 번호를 채운다.
 */
import { businessInfo } from '@/shell/site/business-info';

export const HELP_CONTACT_ID = 'contact';

/** 문의 번호가 있을 때만 참이다. 목차의 `문의` 항목도 이것을 따른다. */
export const hasHelpContact = businessInfo.contactPhone !== null;

function PhoneLink({ phone }: { readonly phone: string }) {
  return (
    <a
      href={`tel:${phone.replaceAll('-', '')}`}
      className='font-semibold text-ink-1 tabular-nums underline-offset-4 hover:underline'
    >
      {phone}
    </a>
  );
}

/** 글 맨 아래 한 줄이다. 라벨과 값으로만 둔다. */
export function HelpContactLine() {
  const phone = businessInfo.contactPhone;
  if (phone === null) return null;
  return (
    <p className='flex flex-wrap gap-x-4 gap-y-1 text-label text-ink-3'>
      <span>
        문의 <PhoneLink phone={phone} />
      </span>
      {businessInfo.supportHours === null ? null : <span>{businessInfo.supportHours}</span>}
    </p>
  );
}

export function HelpContactGroup() {
  const phone = businessInfo.contactPhone;
  if (phone === null) return null;
  return (
    <section aria-labelledby={HELP_CONTACT_ID} className='grid gap-4'>
      <h2 id={HELP_CONTACT_ID} className='scroll-mt-28! text-title font-bold text-ink-1'>
        문의
      </h2>
      <dl className='grid max-w-prose grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body'>
        <dt className='text-ink-3'>전화</dt>
        <dd>
          <PhoneLink phone={phone} />
        </dd>
        {businessInfo.supportHours === null ? null : (
          <>
            <dt className='text-ink-3'>상담 시간</dt>
            <dd className='text-ink-1'>{businessInfo.supportHours}</dd>
          </>
        )}
      </dl>
    </section>
  );
}
