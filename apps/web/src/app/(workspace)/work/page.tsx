/**
 * @module 책임: 넣을 공고(`/work`)에서 주소의 사업장과 거름을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나다. 칸을 뺄 때는
 * 폴더를 지우고 이 파일에서 그 칸의 import, 이름(`BASE`), 자리(`NoticeTiles`), 뼈대, 칸을 놓은 줄을 지운다(#1249).
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { systemClock } from '@eatbid/domain';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense, type ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  myNoticeQueryKeys,
  summarizeMyBidHistoryFromServer
} from '@/api/account/server';
import {
  listOpenAuctionsFromServer,
  NOTICE_SUMMARY_INCLUDE,
  noticePageInput,
  noticeQueryKeys,
  summarizeOpenAuctionsFromServer
} from '@/api/auctions/server';
import { getIntakeMarksFromServer, intakeQueryKeys } from '@/api/intake/server';
import { ForbiddenNotice } from '@/capabilities/account';
import { PassMissingLine, readPassMissing } from '@/capabilities/account/server';
import { firmSearchParsers } from '@/capabilities/operator-firm-browse';
import { ReadFailure } from '@/shared/ui/empty-state';
import { BoardCell, BoardColumn, BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { AreaTile } from './_area/components/area-tile';
import { OtherAreas } from './_area/components/other-areas';
import { AREA_TILE } from './_area/utils/tile';
import { BrowseLoader } from './_components/browse-loader';
import { NoticeBoard } from './_components/notice-board';
import { NoticeHeaderRow } from './_components/notice-header-row';
import { NoticeProvider } from './_components/notice-provider';
import { NoticeSkeleton, NoticeTileSkeleton } from './_components/notice-skeleton';
import { OpenTileButton } from './_components/open-tile-button';
import { DueTile } from './_due/components/due-tile';
import { DUE_TILE } from './_due/utils/tile';
import { ItemTile } from './_item/components/item-tile';
import { ITEM_TILE } from './_item/utils/tile';
import { FirmChoice } from './_notices/components/firm-choice';
import { NoMatches } from './_notices/components/no-matches';
import { NoticeBeside } from './_notices/components/notice-beside';
import { NoticeConditions } from './_notices/components/notice-conditions';
import { NoticeSelection } from './_notices/components/notice-selection';
import { NoticesTile } from './_notices/components/notices-tile';
import { NOTICES_TILE } from './_notices/utils/tile';
import { FirmNames } from './_value/components/firm-names';
import { ValueTile } from './_value/components/value-tile';
import { FIRM_SEARCH_KEY } from './_value/utils/firm-address';
import { firmPlace } from './_value/utils/firm-view';
import { VALUE_TILE } from './_value/utils/tile';
import { noticeSearchParsers } from '@/entities/open-notice/utils/notice-search';
import { loadNotices, type NoticeFirstReads } from './load-notices';

export const metadata = constructMetadata({ title: '넣을 공고' });

type Props = PageProps<'/work'>;
const loadSearch = createLoader({ ...firmSearchParsers, ...noticeSearchParsers });

const OTHERS = [DUE_TILE.id, AREA_TILE.id, ITEM_TILE.id];

/** 늘 펼쳐 두는 칸과 그 밖에 펼칠 수 있는 칸이다. 주소의 칸 이름이 여기에 없으면 목록이 펼쳐진다. 사업장이 한 곳이면 견줄 사업장이 없어 사업장별 추천이 없다. */
const BASE = { id: NOTICES_TILE.id, others: OTHERS };
const BASE_WITH_FIRMS = { ...BASE, others: [...OTHERS, VALUE_TILE.id] };
/** 사업장별 추천 안에서만 뜻이 있는 주소 값이다. */
const INNER = [FIRM_SEARCH_KEY];

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function NoticeTiles({
  notices,
  due,
  area,
  item,
  value
}: Readonly<Record<'notices' | 'due' | 'area' | 'item' | 'value', ReactNode>>) {
  return (
    <>
      <BoardCell share={5} phone='full' tile={notices} />
      <BoardColumn share={1}>
        <BoardCell share={1} tile={due} />
        <BoardCell share={1} tile={area} />
        <BoardCell share={1} phone='full' tile={item} />
        {/* 휴대폰의 첫 화면은 사업장을 골라 보는 목록이라 사업장별 추천을 접힌 칸으로 또 두지 않는다. */}
        {value === null ? null : <BoardCell share={1} phone='none' tile={value} />}
      </BoardColumn>
    </>
  );
}

function NoticeFallback() {
  return (
    <NoticeSkeleton>
      <NoticeTiles
        notices={<NoticeTileSkeleton {...NOTICES_TILE} isBase />}
        due={<NoticeTileSkeleton {...DUE_TILE} />}
        area={<NoticeTileSkeleton {...AREA_TILE} />}
        item={<NoticeTileSkeleton {...ITEM_TILE} />}
        value={<NoticeTileSkeleton {...VALUE_TILE} />}
      />
    </NoticeSkeleton>
  );
}

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다. */
function hydrationOf(
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[],
  { businesses, history, marks, catalog, summary, list }: NoticeFirstReads
) {
  return dehydrateServerReads(
    [
      { queryKey: myBusinessesCacheKey(scope), data: businesses },
      { queryKey: myNoticeQueryKeys.bidHistory(scope, businessIds), data: history },
      { queryKey: intakeQueryKeys.marks(), data: marks },
      { queryKey: noticeQueryKeys.summary(catalog.input), data: catalog.data },
      ...(summary === null
        ? []
        : [{ queryKey: noticeQueryKeys.summary(summary.input), data: summary.data }]),
      ...(list === null || list.data === null
        ? []
        : [
            {
              queryKey: noticeQueryKeys.list(list.input),
              data: { pages: [list.data], pageParams: [null] }
            }
          ])
    ].filter((entry) => entry.data !== null)
  );
}

async function NoticeLoader({ searchParams }: Props) {
  const { firm, biz, ...search } = await loadSearch(searchParams);
  if (firm !== null) return <BrowseLoader firm={firm} />;
  const today = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString();
  const [load, passMissing] = await Promise.all([
    loadNotices({
      businessIds: biz,
      search,
      today,
      readSession: getCurrentSessionFromServer,
      readBusinesses: listMyBusinessesFromServer,
      readHistory: summarizeMyBidHistoryFromServer,
      readMarks: getIntakeMarksFromServer,
      readSummary: (input) =>
        summarizeOpenAuctionsFromServer({ ...input, include: NOTICE_SUMMARY_INCLUDE }),
      readList: async (input) => {
        const read = await listOpenAuctionsFromServer(noticePageInput(input, null));
        return read.kind === 'page' ? read.response : null;
      }
    }),
    readPassMissing()
  ]);
  switch (load.kind) {
    case 'forbidden':
      return (
        <BoardScreen header={<NoticeHeaderRow />}>
          <ForbiddenNotice />
        </BoardScreen>
      );
    case 'failed':
      return (
        <BoardScreen header={<NoticeHeaderRow />}>
          <ReadFailure subject='넣을 공고' />
        </BoardScreen>
      );
    case 'ready': {
      const place = firmPlace(load.reads.businesses?.businesses.length ?? null);
      const pickArea = <OpenTileButton tileId={AREA_TILE.id}>지역 고르기</OpenTileButton>;
      // 이름을 누르면 사업장별 추천이 열린다. 그 칸이 없으면 이름도 두지 않는다.
      const firmNames = place === 'none' ? null : <FirmNames />;
      const beside = <NoticeBeside pickArea={pickArea} firmNames={firmNames} />;
      return (
        <HydrationBoundary state={hydrationOf(load.scope, biz, load.reads)}>
          <NuqsAdapter>
            <NoticeProvider value={{ scope: load.scope, firstDay: today }}>
              <NoticeBoard
                base={place === 'none' ? BASE : BASE_WITH_FIRMS}
                inner={INNER}
                pass={passMissing ? <PassMissingLine /> : null}
              >
                <FirmChoice>
                  <NoticeSelection>
                    <NoticeTiles
                      notices={
                        <NoticesTile
                          pickArea={pickArea}
                          otherAreas={<OtherAreas />}
                          firmNames={firmNames}
                          // 두세 곳이면 사업장별 목록이 옆 칸에서 나오지 않고 이 목록과 자리를 바꾼다.
                          replacedBy={place === 'names' ? VALUE_TILE.id : undefined}
                        />
                      }
                      due={<DueTile list={beside} />}
                      area={<AreaTile list={<NoticeBeside firmNames={firmNames} />} />}
                      item={<ItemTile list={beside} />}
                      value={
                        place === 'none' ? null : (
                          <ValueTile
                            place={place}
                            conditions={<NoticeConditions pickArea={pickArea} />}
                            empty={<NoMatches />}
                          />
                        )
                      }
                    />
                  </NoticeSelection>
                </FirmChoice>
              </NoticeBoard>
            </NoticeProvider>
          </NuqsAdapter>
        </HydrationBoundary>
      );
    }
  }
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다. 첫 읽기 뼈대는 이 Suspense 하나가
// 맡고 `loading.tsx`는 두지 않는다 — 칸의 배치와 뼈대를 이 파일 한 곳에서 고치게 한다.
export default function WorkPage(props: Props) {
  return (
    <Suspense fallback={<NoticeFallback />}>
      <NoticeLoader {...props} />
    </Suspense>
  );
}
