/** @module 책임: 공고 결과 하나를 이름표로 그린다. 결과는 글이 말하고 색은 낙찰(호박)·하한 위(파랑)·그 밖(회색)만 나눈다. */
import { ToneTag } from '@/shared/ui/tone-tag';

import { RESULT_LABEL, type NoticeResult } from '../_utils/notices';

export function ResultTag({ result }: { readonly result: NoticeResult }) {
  if (result === 'won')
    return (
      <ToneTag tone='caution' className='bg-tile-won text-tile-on-won'>
        {RESULT_LABEL.won}
      </ToneTag>
    );
  return (
    <ToneTag tone={result === 'above-floor' ? 'brand' : 'neutral'}>{RESULT_LABEL[result]}</ToneTag>
  );
}
