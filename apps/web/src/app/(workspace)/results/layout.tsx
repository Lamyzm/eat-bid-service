/** @module 책임: `/results` 아래 화면이 함께 지나는 틀 하나를 건다. 어느 화면에 어떤 틀을 줄지는 `ResultsFrame`이 정한다. */
import type { ReactNode } from 'react';

import { ResultsFrame } from './_components/results-frame';

export default function ResultsLayout({ children }: { readonly children: ReactNode }) {
  return <ResultsFrame>{children}</ResultsFrame>;
}
