/**
 * @module 책임: 내 계정의 `크롬 확장` 줄 — 이용권과 상관없이 크롬 웹 스토어로 가는 `크롬에 추가`를 두고, 크롬 계열 PC가 아니면 그 자리에
 * 열 곳만 말한다(#659, PDR 0017 결정 3·8, onboarding spec §4). 라벨과 값만 두고 설명 문장은 두지 않는다. 연결 상태(`연결 전`·`연결됨`)와
 * `추가하는 법`은 준비 순서 블록(#711)과 `/help`(#706)가 들어올 때 이 줄에 더한다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { CHROME_DOWNLOAD_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

import { useBrowserKind } from '../hooks/use-browser-kind';

interface ExtensionCardProps {
  /** 크롬 웹 스토어 주소. 비면(스토어 항목을 내린 경우) 갈 곳 없는 단추를 두지 않으려고 줄째 그리지 않는다. */
  readonly storeUrl: string | null;
}

const LINK_BUTTON = cn(buttonVariants({ variant: 'outline' }), 'justify-self-start');

function NewTabLink({ href, children }: { readonly href: string; readonly children: string }) {
  return (
    <a href={href} target='_blank' rel='noopener noreferrer' className={LINK_BUTTON}>
      {children}
      <span className='sr-only'> (새 탭)</span>
    </a>
  );
}

export function ExtensionCard({ storeUrl }: ExtensionCardProps) {
  const kind = useBrowserKind();
  if (storeUrl === null) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>크롬 확장</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-3'>
        {kind === 'unknown' ? <Skeleton className='h-12 w-32' /> : null}
        {kind === 'chromium' ? <NewTabLink href={storeUrl}>크롬에 추가</NewTabLink> : null}
        {kind === 'other-desktop' ? (
          <>
            <p className='text-sm'>크롬에서 열어 주세요</p>
            <NewTabLink href={CHROME_DOWNLOAD_URL}>크롬 받기</NewTabLink>
          </>
        ) : null}
        {kind === 'not-pc' ? <p className='text-sm'>PC에서 열어 주세요</p> : null}
      </CardContent>
    </Card>
  );
}
