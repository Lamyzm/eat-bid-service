/** @module 책임: 상태 칩을 뜻 색 넷(파랑·호박·빨강·회색)과 글로 그린다. 운영 고객 화면과 수집 관제 화면이 함께 쓴다(#575). */
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';

export type Tone = 'brand' | 'caution' | 'danger' | 'neutral';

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
