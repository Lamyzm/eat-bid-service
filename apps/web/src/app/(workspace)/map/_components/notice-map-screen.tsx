/**
 * @module 책임: 공고 지도 화면을 조립한다 — 틀과 머리(제목·마지막 수집), 왼쪽 소식 판과 오른쪽 칸 지도 판의 자리(확정 시안 A), 그리고 권한
 * 없음·사업장 없음·조회 실패 갈래를 하나씩 고른다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { ReadFailure } from '@/shared/ui/empty-state';

import type { NoticeMapPageView } from '../load-notice-map';
import { AwardFeed } from '../_feed/components/award-feed';
import { MapBoard } from '../_map/components/map-board';
import { NoticeMapFrame } from './notice-map-frame';

export function NoticeMapScreen({
  view,
  scope
}: {
  readonly view: NoticeMapPageView;
  readonly scope: PrivateWorkspaceScope | null;
}) {
  switch (view.kind) {
    case 'forbidden':
      return (
        <NoticeMapFrame>
          <ForbiddenNotice />
        </NoticeMapFrame>
      );
    case 'no-business':
      return (
        <NoticeMapFrame>
          <NoBusinessNotice />
        </NoticeMapFrame>
      );
    case 'failed':
      return (
        <NoticeMapFrame>
          <ReadFailure subject='공고 지도' />
        </NoticeMapFrame>
      );
    case 'ready':
      if (scope === null)
        return (
          <NoticeMapFrame>
            <ReadFailure subject='공고 지도' />
          </NoticeMapFrame>
        );
      return (
        <NoticeMapFrame live>
          {/* 판 꼴은 틀 폭으로 고른다(container query는 자손에만 걸려 바깥 한 겹이 그릇이다). */}
          <div className='map-frame'>
            <div className='map-body'>
              <AwardFeed scope={scope} />
              <MapBoard tileMap={view.tileMap} mine={view.mine} />
            </div>
          </div>
        </NoticeMapFrame>
      );
  }
}
