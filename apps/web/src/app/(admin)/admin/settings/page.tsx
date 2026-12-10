/** @module 책임: 운영 설정 route에서 운영자 연락처·입금 계좌 설정을 요청 쿠키로 읽어 Suspense 안에서 화면을 조립한다(#401). */
import { Suspense } from 'react';
import { connection } from 'next/server';

import { getOperatorContactSettingFromServer } from '@/api/operator/server';

import { SettingsScreen } from './_components/settings-screen';
import { SettingsScreenSkeleton } from './_components/settings-screen-skeleton';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '설정' });

async function SettingsLoader() {
  // 주소·검색어를 읽지 않는 화면이라 빌드가 미리 그리려 한다. 운영자 세션 데이터라 요청 시점으로 고정한다.
  await connection();
  return <SettingsScreen read={await getOperatorContactSettingFromServer()} />;
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<SettingsScreenSkeleton />}>
      <SettingsLoader />
    </Suspense>
  );
}
