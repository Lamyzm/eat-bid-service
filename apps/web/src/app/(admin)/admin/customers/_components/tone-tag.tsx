/** @module 책임: 운영 고객 화면의 상태 칩(이용권·사업장 상태)을 뜻 색 넷(파랑·호박·빨강·회색)과 글로 그린다. */
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';

import type { Tone } from '../_utils/present-customer';

const TONE_CLASS: Readonly<Record<Tone, string>> = {
  brand: 'bg-brand-weak text-brand-strong',
  caution: 'bg-caution-weak text-caution',
  danger: 'bg-danger-weak text-danger',
  neutral: 'bg-press text-ink-2'
};

/** 상태는 색에만 싣지 않는다 — 칩 글이 상태 이름이다. */
export function ToneTag({
  tone,
  children,
  className
}: {
  readonly tone: Tone;
  readonly children: React.ReactNode;
  readonly className?: string;
}) {
  return <Badge className={cn(TONE_CLASS[tone], className)}>{children}</Badge>;
}
