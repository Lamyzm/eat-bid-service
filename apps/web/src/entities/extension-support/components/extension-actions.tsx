/**
 * @module 책임: 크롬 확장을 추가하는 자리(내 계정 칸과 확장 설치 화면)의 행동 — 크롬 계열 PC면 크롬 웹 스토어로 가는 `크롬에 추가`, 사이드 패널을 못 돌리는 오래된 크롬이면 업데이트 안내(#1115), 아니면 그 자리에 열 곳(`크롬에서 열어
 * 주세요`·`크롬 받기`, `PC에서 열어 주세요`)을 그린다(#659, PDR-0017 결정 3·8, onboarding spec §1.2). 이용권과 상관없이 보인다.
 */
'use client';

import { SidePanelTooOld } from '@/entities/extension-support/components/side-panel-too-old';
import { useBrowserKind } from '@/entities/extension-support/hooks/use-browser-kind';
import { useSidePanelSupport } from '@/entities/extension-support/hooks/use-side-panel-support';
import { cn } from '@/shared/lib/cn';
import { CHROME_DOWNLOAD_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

interface ExtensionActionsProps {
  /** 크롬 웹 스토어 주소. 비면(스토어 항목을 내린 경우) 갈 곳 없는 단추를 두지 않는다. */
  readonly storeUrl: string | null;
  /**
   * 파란 주 단추로 그릴지다. 파란 주 단추는 사장님이 지금 그 자리에서 할 수 있는 첫 행동 하나에만 둔다 — 이용권을 기다리는 동안에는 이 단추가
   * 그 행동이다(spec §1.2).
   */
  readonly primary: boolean;
  /**
   * 휴대폰에서 `크롬 받기`까지 둘지다. 설치 화면만 켠다 — 내 계정의 작은 칸에는 안내 한 줄만 둔다.
   */
  readonly chromeLinkOnPhone?: boolean;
}

function NewTabLink({
  href,
  primary,
  children
}: {
  readonly href: string;
  readonly primary: boolean;
  readonly children: string;
}) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className={cn(
        buttonVariants({ variant: primary ? 'default' : 'neutral' }),
        'justify-self-start'
      )}
    >
      {children}
      <span className='sr-only'> (새 탭)</span>
    </a>
  );
}

export function ExtensionActions({
  storeUrl,
  primary,
  chromeLinkOnPhone = false
}: ExtensionActionsProps) {
  const kind = useBrowserKind();
  const sidePanel = useSidePanelSupport();
  if (kind === 'unknown' || (kind === 'chromium' && sidePanel === 'unknown'))
    return <Skeleton className='h-10 w-32' />;
  if (kind === 'not-pc' && !chromeLinkOnPhone)
    return <p className='text-body text-ink-2'>PC에서 열어 주세요</p>;
  if (kind === 'other-desktop' || kind === 'not-pc') {
    return (
      <div className='flex flex-wrap items-center gap-3'>
        <p className='text-body text-ink-2'>
          {kind === 'not-pc' ? 'PC의 크롬에서 열어 주세요' : '크롬에서 열어 주세요'}
        </p>
        <NewTabLink href={CHROME_DOWNLOAD_URL} primary={false}>
          크롬 받기
        </NewTabLink>
      </div>
    );
  }
  // 사이드 패널(Chrome 114+)을 못 돌리는 크롬이면 스토어도 설치를 막으므로(manifest minimum_chrome_version) 추가 단추 대신 할 일을 준다.
  if (sidePanel !== 'supported' && sidePanel !== 'unknown')
    return <SidePanelTooOld advice={sidePanel} />;
  if (storeUrl === null) return null;
  return (
    <NewTabLink href={storeUrl} primary={primary}>
      크롬에 추가
    </NewTabLink>
  );
}
