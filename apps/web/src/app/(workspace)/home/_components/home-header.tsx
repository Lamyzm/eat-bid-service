/** @module 책임: 홈의 사업장 고르기와 수집 늦음 표지를 만들어 머리 자리에 넣는다. 고를 것이 없는 한 곳 계정에는 그 사업장 이름이 같은 자리에 선다. */
'use client';

import { AccountBusinessPicker } from '@/entities/business-picker/components/account-business-picker';

import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import { lateReach } from '../_utils/intake-mark';
import { HomeHeaderRow } from './home-header-row';
import { IntakeLateMark } from './intake-late-mark';

export function HomeHeader() {
  const late = lateReach(useIntakeMarks());
  return (
    <HomeHeaderRow
      late={late === null ? null : <IntakeLateMark reach={late.reach} />}
      picker={<Picker />}
    />
  );
}

function Picker() {
  const { businesses } = useHomeBusinesses();
  const { picked, pick } = usePickedBusinesses();
  return <AccountBusinessPicker businesses={businesses} picked={picked} onPick={pick} />;
}
