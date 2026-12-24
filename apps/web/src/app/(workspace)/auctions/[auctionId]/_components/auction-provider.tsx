/** @module 책임: 공고 상세의 칸에 공고, 계정 범위, 첫 조회 조건을 나눠 주는 client 껍데기다. 서버가 만든 값을 받아 context에 얹기만 한다. */
'use client';

import type { ReactNode } from 'react';

import { AuctionScopeContext, type AuctionScope } from '../_hooks/use-auction-scope';

export function AuctionProvider({
  value,
  children
}: {
  readonly value: AuctionScope;
  readonly children: ReactNode;
}) {
  return <AuctionScopeContext value={value}>{children}</AuctionScopeContext>;
}
