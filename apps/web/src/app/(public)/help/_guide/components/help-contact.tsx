/**
 * @module 책임: 도움말 글마다 맨 아래 문의 줄을 공개 사업자 정보(`shell/site/business-info`)에서 그린다.
 *
 * 상담 시간은 전화를 받는 시간이라(PDR-0017 결정 6) 번호가 없으면 시간만 홀로 그리지 않는다. 번호가 `null`이면 글 아래 줄을 그리지 않고, 바닥글의 "입력 필요"도 빌려 쓰지 않는다 — 공개 전 조건(onboarding spec §6)이 번호를 채운다.
 */
import { cn } from '@/shared/lib/cn';
import { businessInfo } from '@/shell/site/business-info';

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
export function HelpContactLine({ className }: { readonly className?: string }) {
  const phone = businessInfo.contactPhone;
  if (phone === null) return null;
  return (
    <p className={cn('flex flex-wrap gap-x-4 gap-y-1 text-table text-ink-3', className)}>
      <span>
        문의 <PhoneLink phone={phone} />
      </span>
      {businessInfo.supportHours === null ? null : <span>{businessInfo.supportHours}</span>}
    </p>
  );
}
