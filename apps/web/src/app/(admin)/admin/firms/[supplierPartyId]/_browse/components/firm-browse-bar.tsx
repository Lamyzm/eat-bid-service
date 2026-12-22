/**
 * @module 책임: 운영 업체 화면(업체 한 곳·업체 성적)의 업체 둘러보기 막대 — 업체 검색 칸과 최근 본 업체 칩 — 를 그리고, 고른 업체를 최근 본 업체에
 * 남긴 뒤 같은 화면의 그 업체로 보낸다(#1176). 옛 성적 화면의 막대(`FirmBar`)는 주소의 `firm`을 바꿔 그 자리에서 다시 그렸지만, 운영
 * 화면은 업체마다 주소가 따로 있어 화면을 옮긴다.
 *
 * 최근 본 업체는 고른 업체 하나가 맨 앞에 서야 하므로 남긴 뒤에 옮긴다. 남기지 못해도 옮긴다 — 칩은 다시 찾는 편의일 뿐이다. 남기는 동안
 * 다른 업체를 누르면 받지 않는다. 두 요청이 따로 돌면 끝나는 순서가 누른 순서와 달라 마지막에 누른 업체가 아닌 쪽으로 간다.
 */
'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { recordOperatorRecentFirm } from '@/api/operator';
import { FirmSearchCombobox, type FirmChip } from '@/capabilities/operator-firm-browse';
import { buildFirmReviewRoute, buildFirmRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { notifyFailure } from '@/shared/ui/notify';
import { Spinner } from '@/shared/ui/spinner';

/** 어느 화면에서 막대를 쓰는가다. 고른 업체도 같은 화면으로 간다. */
export type FirmBrowseScreen = 'firm' | 'review';

export function FirmBrowseBar({
  recent,
  currentFirmId,
  screen
}: {
  readonly recent: readonly FirmChip[];
  /** 지금 보는 업체다. 칩에서 이 업체를 지금 고른 것으로 알린다. */
  readonly currentFirmId: string;
  readonly screen: FirmBrowseScreen;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [recording, setRecording] = useState(false);

  const hrefOf = (firmId: string) =>
    screen === 'review' ? buildFirmReviewRoute(firmId) : buildFirmRoute(firmId);
  const choose = async (firmId: string) => {
    if (recording) return;
    setRecording(true);
    try {
      await recordOperatorRecentFirm(firmId);
    } catch {
      notifyFailure('최근 본 업체에 남기지 못했어요.', { id: 'operator-recent-firm' });
    } finally {
      setRecording(false);
    }
    startTransition(() => router.push(hrefOf(firmId)));
  };
  const busy = pending || recording;

  return (
    <div
      role='group'
      aria-label='업체 둘러보기'
      aria-busy={busy}
      className='flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:justify-end'
    >
      {/* 자리를 늘 비워 둔다. 진행 표시가 나타날 때 칸이 옆으로 밀리면 고르려던 줄이 손 밑에서 움직인다. */}
      <span className='flex size-4 shrink-0 items-center justify-center'>
        {busy ? <Spinner className='text-muted-foreground' /> : null}
      </span>
      <FirmSearchCombobox onChoose={(firmId) => void choose(firmId)} />
      {recent.length === 0 ? null : (
        <div
          role='group'
          aria-label='최근 본 업체'
          className='flex min-w-0 max-w-full items-center gap-2 overflow-x-auto'
        >
          <span aria-hidden className='shrink-0 text-label font-bold text-muted-foreground'>
            최근
          </span>
          {recent.map((chip) => (
            // 칩은 주소를 바꾸는 이동이라 링크다 — 새 탭 열기·주소 복사가 된다. 같은 창에서 누를 때만 최근 본 업체에 남긴 뒤 옮긴다.
            <Link
              key={chip.firmId}
              href={hrefOf(chip.firmId)}
              // 칩은 지금 보는 업체 하나를 가리키는 자리라 토글(aria-pressed)이 아니라 지금 고른 것(aria-current)이다.
              aria-current={chip.firmId === currentFirmId ? 'page' : undefined}
              onClick={(event) => {
                if (
                  event.defaultPrevented ||
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                // 이미 보는 업체를 다시 누르면 같은 주소로 다시 가며 고른 기간이 기본값으로 돌아간다. 옮길 곳이 없으니 가만히 둔다.
                if (chip.firmId === currentFirmId) return;
                void choose(chip.firmId);
              }}
              className={cn(
                'pressable inline-flex h-10 shrink-0 items-center rounded-control px-3.5 text-body font-bold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                chip.firmId === currentFirmId ? 'bg-foreground text-card' : 'bg-card hover:bg-muted'
              )}
            >
              {chip.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
