/** @module 책임: 수집 표지로 머리의 `수집 늦음` 글과, 다시 읽을 때를 알리는 build 표지를 정한다. 늦음 판정은 서버가 하고 여기서는 글로만 옮긴다. */
import type { IntakeStatusV1Response } from '@/api/intake';

import { sinceText } from './day-text';

/** 넣을 공고는 새 공고 갈래만 읽으므로 그 갈래의 늦음만 말한다. 늦지 않았거나 표지를 못 읽었으면 null이다. */
export function noticeLate(
  marks: IntakeStatusV1Response | null
): { readonly reach: string | null } | null {
  if (marks === null || marks.notices.state !== 'late') return null;
  const through = marks.visible.noticesThrough ?? null;
  return { reach: through === null ? null : `${sinceText(through, marks.asOf)}까지 반영했어요` };
}
