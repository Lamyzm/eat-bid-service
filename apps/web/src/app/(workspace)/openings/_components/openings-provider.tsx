/** @module 책임: 전국 개찰에 고정된 사실(계정 범위, 오늘)을 나눠 주는 client 껍데기다. 서버가 정한 값을 context에 얹기만 한다. */
'use client';

import type { ReactNode } from 'react';

import { OpeningsScopeContext, type OpeningsScope } from '../_hooks/use-openings-scope';

export function OpeningsProvider({
  value,
  children
}: {
  readonly value: OpeningsScope;
  readonly children: ReactNode;
}) {
  return <OpeningsScopeContext value={value}>{children}</OpeningsScopeContext>;
}
