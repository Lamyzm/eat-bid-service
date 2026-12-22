/**
 * @module 책임: 부품 미리보기 첫 화면(`/preview/parts`) — 부품마다 한 장인 미리보기 화면으로 가는 목록 — 을 그린다(#1177). 문은 layout이 맡는다.
 */
import Link from 'next/link';

import { Card } from '@/shared/ui/card';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { PREVIEW_PARTS } from './_utils/preview-parts';

export const metadata = constructMetadata({ title: '부품 미리보기' });

export default function PartsPreviewIndexPage() {
  return (
    <PageFrame labelledBy='parts-preview-title' width='flow' slot='parts-preview'>
      <PageHeader id='parts-preview-title' title='부품 미리보기' aside='시안 1797778559-692d' />
      <ul className='grid gap-3 md:grid-cols-2'>
        {PREVIEW_PARTS.map((part) => (
          <li key={part.href}>
            <Card variant='kit' className='h-full'>
              <Link
                href={part.href}
                className='flex h-full cursor-pointer items-center gap-4 px-5 py-4 outline-hidden pressable hover:bg-press focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-brand'
              >
                <span className='grid min-w-0 flex-1 gap-1'>
                  <span className='text-heading font-bold text-ink-1'>{part.title}</span>
                  <span className='text-label text-ink-2'>{part.summary}</span>
                  <span className='text-table text-ink-3'>쓰는 화면: {part.screens}</span>
                </span>
                <Icons.chevronRight aria-hidden className='size-4 shrink-0 text-ink-3' />
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </PageFrame>
  );
}
