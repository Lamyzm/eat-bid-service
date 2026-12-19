/**
 * @module 책임: 공고 지도 왼쪽 소식 줄의 읽기와 들어옴을 소유한다 — 내 지역 낙찰 첫 쪽을 읽고, 수집 표지의 회차 요약 build가 바뀌면 다시 읽어
 * 새 줄을 보던 목록에 끼우지 않고 기다리게 하며(`새 결과 N건 · 맨 위로`), 끼운 줄에 들어온 시각을 붙인다(PDR-0032 결정 5, ADR 0121 결정 4).
 *
 * 들어온 시각은 이 화면이 그 줄을 처음 받은 수집 표지의 시각이다. 결과 탭(`/results/others`)에는 바뀐 줄 읽기 operation이 없어 mart의
 * `result_visible_at`을 받을 수 없으므로, 화면을 연 동안 들어온 줄만 표지를 단다 — 연 순간 이미 있던 줄에는 표지가 없다.
 */
'use client';

import type { MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { myResultsQueries, type PrivateWorkspaceScope } from '@/api/account';
import { useIntakeStatus, type IntakeStatusRead } from '@/capabilities/live-intake';

/** 사업장을 고르지 않은 계정 전체다. 주소에 사업장 고름이 없는 화면이라 결과 탭의 기본 key와 같다. */
const ALL_BUSINESSES: readonly string[] = [];

export type AwardFeedRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'feed';
      readonly response: MyAreaAwardsV1Response;
      /** 보여 줄 줄 id다(기다리는 새 줄은 빠져 있다). */
      readonly shown: ReadonlySet<string>;
      readonly waiting: number;
      readonly release: () => void;
      /** 줄 id → 들어온 시각(수집 표지 시각)이다. */
      readonly arrivals: ReadonlyMap<string, string>;
      readonly intake: IntakeStatusRead;
    };

export function useAwardFeed(scope: PrivateWorkspaceScope): AwardFeedRead {
  const query = useInfiniteQuery(myResultsQueries.awards(scope, ALL_BUSINESSES));
  const intake = useIntakeStatus();
  const buildId = intake.kind === 'ready' ? intake.status.visible.roundSummaryBuildId : null;
  const asOf = intake.kind === 'ready' ? intake.status.asOf : null;
  const [seenBuild, setSeenBuild] = useState<string | null>(buildId);
  const first = query.data?.pages[0];
  const response = first?.kind === 'awards' ? first.response : null;
  const ids = useMemo(() => response?.rows.map((row) => row.auctionId) ?? [], [response]);
  const [shown, setShown] = useState<ReadonlySet<string> | null>(null);
  const [arrivals, setArrivals] = useState<ReadonlyMap<string, string>>(new Map());

  // 표지의 build가 처음 읽은 것과 달라질 때만 다시 읽는다 — 30초마다 목록 전체를 다시 받지 않는다(ADR 0121 결정 4).
  const { refetch } = query;
  useEffect(() => {
    if (buildId === null) return;
    if (seenBuild === null) {
      setSeenBuild(buildId);
      return;
    }
    if (buildId === seenBuild) return;
    setSeenBuild(buildId);
    void refetch();
  }, [buildId, seenBuild, refetch]);

  // 첫 목록은 그대로 보인다.
  useEffect(() => {
    if (shown === null && ids.length > 0) setShown(new Set(ids));
  }, [ids, shown]);

  if (first === undefined) {
    if (query.isError) return { kind: 'failed', retry: () => void query.refetch() };
    return { kind: 'pending' };
  }
  if (first.kind === 'forbidden' || response === null) return { kind: 'forbidden' };
  const visible = shown ?? new Set(ids);
  const fresh = ids.filter((id) => !visible.has(id));
  return {
    kind: 'feed',
    response,
    shown: visible,
    waiting: fresh.length,
    release: () => {
      setShown(new Set(ids));
      if (asOf === null) return;
      setArrivals((previous) => {
        const next = new Map(previous);
        for (const id of fresh) next.set(id, asOf);
        return next;
      });
    },
    arrivals,
    intake
  };
}
