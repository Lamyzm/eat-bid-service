/** @module 책임: 펼친 도움말 칸 — 왼쪽 주제 고르기와 도움말 첫 화면으로 가는 길, 문의 전화, 오른쪽 고른 주제의 답 — 을 잇는다. 고른 주제는 펼쳐 있는 동안만 산다. */
'use client';

import Link from 'next/link';
import { useState } from 'react';

import { buttonVariants } from '@/shared/ui/button';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { ContactLine } from '@/app/(workspace)/account/_components/contact-line';
import { useInquiryRoute } from '@/app/(workspace)/account/_hooks/use-inquiry-route';
import { HELP_TOPICS, type HelpTopic } from '../utils/topics';
import { HelpAnswer } from './help-answer';

export default function HelpFull() {
  const [topic, setTopic] = useState<HelpTopic>(HELP_TOPICS[0]);
  const inquiry = useInquiryRoute();
  return (
    <TileFull>
      <TileSide>
        <ToggleGroup
          aria-label='도움말 주제'
          orientation='vertical'
          spacing={1.5}
          // 휴대폰은 왼쪽 자리가 낮다. 주제를 한 줄에 여럿 놓아 다섯이 스크롤 없이 다 보인다.
          className='min-h-0 w-full overflow-y-auto max-sm:flex-wrap max-sm:data-vertical:flex-row'
          value={[topic.id]}
          // 켜진 것을 다시 누르면 빈 배열이 온다. 답은 늘 하나라 무시한다.
          onValueChange={([id]) => {
            const next = HELP_TOPICS.find((candidate) => candidate.id === id);
            if (next !== undefined) setTopic(next);
          }}
        >
          {HELP_TOPICS.map(({ id, title }) => (
            <ToggleGroupItem
              key={id}
              value={id}
              className='h-12 justify-start rounded-control bg-tile-track px-4 max-sm:h-10 max-sm:w-auto max-sm:px-3 text-control font-bold text-tile-ink hover:bg-tile-line hover:text-tile-ink focus-visible:ring-inset aria-pressed:bg-tile-ink aria-pressed:text-tile-ground'
            >
              {title}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className='mt-auto grid shrink-0 gap-2.5'>
          <Link href='/help' className={buttonVariants({ variant: 'neutral' })}>
            도움말 모두 보기
          </Link>
          <ContactLine />
        </div>
      </TileSide>
      <TileSheet title={topic.title}>
        <div className='mx-2.5 text-body leading-relaxed text-pretty'>
          <HelpAnswer id={topic.id} inquiry={inquiry} />
        </div>
      </TileSheet>
    </TileFull>
  );
}
