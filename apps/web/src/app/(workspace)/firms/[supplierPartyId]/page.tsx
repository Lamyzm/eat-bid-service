/**
 * @module 책임: 업체 상세 route(`/firms/[supplierPartyId]`)에서 업체 화면 플래그를 보고(닫혔으면 없는 화면), 주소의 숫자 업체 ID·보는 범위로 업체
 * 상세 조회를 Suspense 안에서 조립해 화면에 넘긴다. 없는 업체는 `notFound()`로 보낸다(#1005).
 */
import { notFound } from 'next/navigation';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense } from 'react';

import { listMyBusinessesFromServer } from '@/api/account/server';
import { getFirmProfileFromServer, listFirmBidsFromServer } from '@/api/firms/server';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { constructMetadata } from '@/shell/site/metadata';

import { FirmScreen } from './_components/firm-screen';
import { FirmScreenSkeleton } from './_components/firm-screen-skeleton';
import { loadFirm } from './load-firm';

export const metadata = constructMetadata({ title: '업체' });

type Props = PageProps<'/firms/[supplierPartyId]'>;

async function FirmLoader({ params, searchParams }: Props) {
  const [{ supplierPartyId }, search] = await Promise.all([params, searchParams]);
  // 플래그는 주소를 기다린 뒤(요청 시점)에 읽는다 — build 때 굳지 않고 배포 설정만으로 열고 닫는다.
  if (!firmPagesOpen()) notFound();
  const view = await loadFirm({
    supplierPartyId,
    search,
    readProfile: getFirmProfileFromServer,
    readBids: listFirmBidsFromServer,
    readBusinesses: listMyBusinessesFromServer
  });
  if (view.kind === 'not-found') notFound();
  // 넣은 값 그림의 크게 보기 판이 주소(`big`)로 열고 닫는다. canonical route는 이 경계 안에서 nuqs adapter를 새로 단다(apps/web AGENTS).
  return (
    <NuqsAdapter>
      <FirmScreen view={view} />
    </NuqsAdapter>
  );
}

// params를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function FirmPage(props: Props) {
  return (
    <Suspense fallback={<FirmScreenSkeleton />}>
      <FirmLoader {...props} />
    </Suspense>
  );
}
