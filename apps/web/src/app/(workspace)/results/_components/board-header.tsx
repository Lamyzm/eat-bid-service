/** @module 책임: 결과 화면의 기간 고르기와 사업장 고르기를 만들어 머리 자리에 넣는다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import { AccountBusinessPicker } from '@/entities/business-picker/components/account-business-picker';

import { useBoardBusinesses } from '../_hooks/use-board-businesses';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { BoardHeaderRow } from './board-header-row';
import { LateMark } from './late-mark';
import { PeriodPicker } from './period-picker';

/** @param period 넣은 공고가 하나도 없는 계정에는 고를 기간이 없다. */
export function BoardHeader({ period = true }: { readonly period?: boolean }) {
  return (
    <BoardHeaderRow
      late={<LateMark />}
      period={period ? <PeriodPicker /> : null}
      picker={<Picker />}
    />
  );
}

function Picker() {
  const { businesses } = useBoardBusinesses();
  const { picked, pick } = usePickedBusinesses();
  return <AccountBusinessPicker businesses={businesses} picked={picked} onPick={pick} />;
}
