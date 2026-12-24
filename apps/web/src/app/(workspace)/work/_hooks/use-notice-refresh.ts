/**
 * @module 책임: 화면을 보는 동안 새 공고가 반영되면(수집 표지의 build가 바뀌면) 넣을 공고의 읽기를 한 번 다시 부른다. 앞 목록과 숫자는 새 답이 올 때까지 그대로
 * 둔다(ADR 0129 결정 4).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { myNoticeQueryKeys } from '@/api/account';
import { noticeQueryKeys } from '@/api/auctions';

import { useIntakeMarks } from './use-intake-marks';
import { useNoticeScope } from './use-notice-scope';

export function useNoticeRefresh(): void {
  const { scope } = useNoticeScope();
  const client = useQueryClient();
  const build = useIntakeMarks()?.visible.openAuctionBuildId ?? null;
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (build === null) return;
    const changed = shown.current !== null && shown.current !== build;
    shown.current = build;
    if (!changed) return;
    void client.invalidateQueries({ queryKey: noticeQueryKeys.root() });
    void client.invalidateQueries({ queryKey: myNoticeQueryKeys.root(scope) });
  }, [build, client, scope]);
}
