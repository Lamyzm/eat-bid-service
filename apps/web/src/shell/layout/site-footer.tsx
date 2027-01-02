/**
 * @module 책임: 모든 화면 아래에 서는 바닥글(소개·약관·방침 링크와 사업자 정보)의 모양과 칸 순서를 소유한다. 값은 사업자 정보 한 자리
 * (`shell/site/business-info`)에서만 읽어 바닥글·약관·방침이 같은 연락처를 보인다. 값이 없는 칸은 그리지 않는다 — 빈칸은
 * 사업자 정보 모듈의 `PENDING_LEGAL_FIELDS`가 기다리는 일과 함께 지킨다(#709).
 */
import Link from 'next/link';

import { LANDING_PATH } from '@/routing/landing';
import { businessInfo, ftcBusinessInfoUrl } from '@/shell/site/business-info';
import type { BusinessField } from '@/shell/site/business-info';
import { MailLink } from '@/shell/site/mail-link';

/** 전자상거래법 제10조(사이버몰 운영자 표시)와 시행령 제11조의4가 초기 화면에 두라는 칸이다. 문의 메일은 링크라 아래에 따로 둔다. */
const BUSINESS_ROWS: readonly { readonly label: string; readonly value: BusinessField }[] = [
  { label: '상호', value: businessInfo.companyName },
  { label: '대표', value: businessInfo.representative },
  { label: '사업자등록번호', value: businessInfo.registrationNumber },
  { label: '통신판매업 신고번호', value: businessInfo.mailOrderNumber },
  { label: '주소', value: businessInfo.address },
  { label: '전화', value: businessInfo.contactPhone },
  { label: '호스팅 제공자', value: businessInfo.hostingProvider }
];

/** 채운 칸만 남긴다. 손님에게 자리 글을 보이지 않는다(#709). */
const FILLED_ROWS = BUSINESS_ROWS.flatMap((row) =>
  row.value === null ? [] : [{ label: row.label, value: row.value }]
);

const HAS_BUSINESS_ROWS = FILLED_ROWS.length > 0 || businessInfo.contactEmail !== null;

const FTC_URL = ftcBusinessInfoUrl(businessInfo.registrationNumber);

interface SiteFooterProps {
  /** 바닥글 마지막 줄 앞에 서는 한 줄이다. 처음 오는 사람만 보는 화면(랜딩)이 넘기고 업무 화면은 넘기지 않는다. */
  readonly note?: React.ReactNode;
  /** 랜딩으로 가는 `eatbid 소개`를 둘지다. 랜딩만 끈다 — 지금 보는 화면으로 가는 링크가 되기 때문이다(#1269). */
  readonly introLink?: boolean;
}

export function SiteFooter({ note, introLink = true }: SiteFooterProps) {
  return (
    <footer data-slot='site-footer' className='border-t border-line bg-panel'>
      <div data-slot='site-footer-inner' className='grid gap-4 pt-8 pb-12 text-label text-ink-3'>
        <nav aria-label='eatbid 안내'>
          <ul className='flex flex-wrap gap-x-5 gap-y-2'>
            {introLink ? (
              <li>
                {/* 바닥글은 모든 화면에 있어 미리 불러오면 화면마다 랜딩을 한 번씩 받는다. 누를 때만 읽는다. */}
                <Link
                  href={LANDING_PATH}
                  prefetch={false}
                  className='inline-block py-1 text-ink-2 underline-offset-4 hover:underline'
                >
                  eatbid 소개
                </Link>
              </li>
            ) : null}
            <li>
              <Link
                href='/help/install'
                prefetch={false}
                className='inline-block py-1 text-ink-2 underline-offset-4 hover:underline'
              >
                확장 설치
              </Link>
            </li>
            <li>
              <Link
                href='/terms'
                className='inline-block py-1 text-ink-2 underline-offset-4 hover:underline'
              >
                이용약관
              </Link>
            </li>
            <li>
              {/* 개인정보처리방침은 다른 고지와 구분되게 굵게 둔다(개인정보보호위원회 처리방침 작성지침의 공개 방법). */}
              <Link
                href='/privacy'
                className='inline-block py-1 font-bold text-ink-2 underline-offset-4 hover:underline'
              >
                개인정보처리방침
              </Link>
            </li>
          </ul>
        </nav>
        {/* 채운 칸이 하나도 없으면 빈 목록을 두지 않는다(#709). */}
        {HAS_BUSINESS_ROWS ? (
          <dl className='flex flex-wrap gap-x-5 gap-y-1'>
            {FILLED_ROWS.map((row) => (
              <div key={row.label} className='flex min-w-0 gap-1.5'>
                <dt className='whitespace-nowrap'>{row.label}</dt>
                <dd className='break-keep break-words text-ink-2'>{row.value}</dd>
              </div>
            ))}
            {businessInfo.contactEmail === null ? null : (
              <div className='flex min-w-0 items-baseline gap-1.5'>
                <dt className='whitespace-nowrap'>문의 메일</dt>
                <dd className='break-keep break-words text-ink-2'>
                  <MailLink email={businessInfo.contactEmail} className='inline-block py-1' />
                </dd>
              </div>
            )}
          </dl>
        ) : null}
        {/* 공정위 사업자정보 공개 페이지는 사업자등록번호가 생기면 나온다(#709). */}
        {FTC_URL === null ? null : (
          <p>
            <a
              href={FTC_URL}
              target='_blank'
              rel='noreferrer'
              className='inline-block py-1 text-ink-2 underline-offset-4 hover:underline'
            >
              사업자정보 확인<span className='sr-only'> (새 창)</span>
            </a>
          </p>
        )}
        {note}
        <p>© eatbid</p>
      </div>
    </footer>
  );
}
