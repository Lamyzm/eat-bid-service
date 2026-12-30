/** @module 책임: 공고 줄 오른쪽 끝의 상태 한마디(결과, 넣음, eatbid 추천, 하한율 88%, 계산 전)를 뜻에 맞는 색으로 그린다. */
import { cn } from '@/shared/lib/cn';

import type { NoticeWord } from '../utils/notice-word';

const TONE: Readonly<Record<NoticeWord['tone'], string>> = {
  won: 'font-bold text-caution',
  mine: 'text-brand-strong',
  eatbid: 'text-eatbid',
  quiet: 'text-ink-2'
};

export function NoticeStatus({ word }: { readonly word: NoticeWord | null }) {
  return word === null ? null : (
    <span className={cn('shrink-0 text-label font-semibold whitespace-nowrap', TONE[word.tone])}>
      {word.text}
    </span>
  );
}
