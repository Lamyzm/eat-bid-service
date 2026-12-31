/** @module 책임: 남은 시간이나 지난 시간을 숫자와 작은 단위로 쓴다. 1분이 지날 때 숫자가 굴러간다. */
import { Fragment } from 'react';

import { FlowText } from '@/shared/ui/flow-number';

import type { Progress } from '../utils/progress';

/** 낱말이거나 숫자가 둘이면 글이 길어 한 단 작게 쓴다. */
export const isLongTime = (main: Progress['main']) => main.kind === 'word' || main.parts.length > 1;

export function ProgressTime({ main }: { readonly main: Progress['main'] }) {
  if (main.kind === 'word') return main.text;
  return main.parts.map(({ amount, unit }, index) => (
    <Fragment key={unit}>
      {index === 0 ? null : ' '}
      <FlowText roll='digits' followed>
        {String(amount)}
      </FlowText>
      <small>{unit}</small>
    </Fragment>
  ));
}
