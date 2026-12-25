/** @module 책임: 운영자가 업체 하나의 넣을 공고를 둘러보는 화면(`?firm=`)을 읽고 세운다. 업체 한 장은 고객의 목록과 읽는 길도 줄의 꼴도 달라 펼침판을 쓰지 않는다(#251). */
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import {
  getCurrentSessionFromServer,
  getMyBidBoardFromServer,
  type CurrentSessionRead
} from '@/api/account/server';
import { listOperatorRecentFirmsFromServer } from '@/api/operator/server';
import { FirmBar, presentFirmChip, type FirmChip } from '@/capabilities/operator-firm-browse';

import { loadBrowse } from '../load-browse';
import { BrowseScreen } from './browse-screen';

/** 세션을 읽지 못했거나 옛 server라 표시가 없으면 운영자가 아니라고 읽는다. 막대가 늦게 나타나는 편이 잘못 보이는 것보다 낫다. */
function isOperator(read: CurrentSessionRead): boolean {
  return (
    read.kind === 'session' && read.response.state === 'active' && read.response.operator === true
  );
}

/** 최근 본 업체를 못 읽으면 칩 없이 막대만 둔다. 칩은 다시 찾는 편의라 화면 전체를 실패로 만들지 않는다. */
async function readRecentChips(): Promise<readonly FirmChip[]> {
  const read = await listOperatorRecentFirmsFromServer().catch(() => null);
  return read?.kind === 'firms' ? read.response.firms.map(presentFirmChip) : [];
}

export async function BrowseLoader({ firm }: { readonly firm: string }) {
  const load = loadBrowse({
    firm,
    readBrowse: (firmId) => getMyBidBoardFromServer({ firm: firmId })
  });
  const operator = isOperator(await getCurrentSessionFromServer());
  const [view, recent] = await Promise.all([
    load,
    operator ? readRecentChips() : Promise.resolve([])
  ]);
  return (
    <NuqsAdapter>
      <BrowseScreen view={view} tools={operator ? <FirmBar recent={recent} /> : null} />
    </NuqsAdapter>
  );
}
