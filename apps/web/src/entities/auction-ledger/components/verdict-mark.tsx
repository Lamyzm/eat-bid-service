/**
 * @module 책임: 성적의 결론 표지(eatbid 값이 나아요·내 값이 나아요·비슷해요·차이 없음·아직 모름(공고 N건)) 하나를 그린다. 결과 화면 띠와 성적
 * 화면이 같은 표지를 같은 말로 내게 한다(ui-words.md).
 */
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import type { Verdict } from '../utils/ledger-score';

function verdictText(verdict: Verdict): string {
  switch (verdict.kind) {
    case 'eatbid-better':
      return 'eatbid 값이 나아요';
    case 'mine-better':
      return '내 값이 나아요';
    case 'same':
      return '차이 없음';
    case 'similar':
      return '비슷해요';
    case 'not-yet':
      return `아직 모름(공고 ${formatCount(verdict.notices)})`;
  }
}

export function VerdictMark({ verdict }: { readonly verdict: Verdict }) {
  return (
    <span
      data-slot='score-verdict'
      data-verdict={verdict.kind}
      className={cn(
        'inline-flex h-8 items-center rounded-full px-3 text-label font-bold whitespace-nowrap',
        verdict.kind === 'eatbid-better' ? 'bg-brand-weak text-brand-strong' : 'bg-press text-ink-1'
      )}
    >
      {verdictText(verdict)}
    </span>
  );
}
