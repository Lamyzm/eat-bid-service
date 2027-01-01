/**
 * @module 책임: 지금 소리 내어 읽을 글을 파란 칸에 크게 그린다. 어느 차례를 읽어도 칸의 높이가 같아 아래 단추가 움직이지 않는다(#1693).
 */
import type { ReactNode, Ref } from 'react';

import { FirmTile } from '@/app/(admin)/admin/firms/_listed-firm/components/firm-tile';
import type { ScriptPart } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { cn } from '@/shared/lib/cn';

import './speech-tile.css';

/** 대본 칸의 세로 배치다. 넓으면 창 높이를 채우고, 상대 말 단추가 쓰고 남은 높이를 읽는 글이 갖는다. */
export const TALK_STACK = 'flex flex-col gap-3 p-3.5 lg:min-h-full';
export const SPEECH_HEIGHT = 'h-61 shrink-0 lg:h-auto lg:max-h-96 lg:grow lg:basis-61';

export function SpeechTile({
  headingRef,
  heading,
  parts,
  actions
}: {
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly heading: string;
  readonly parts: readonly ScriptPart[];
  readonly actions: ReactNode;
}) {
  return (
    <FirmTile
      tone='blue'
      // 좁으면 아래쪽 상대 말을 눌러도 답이 보이게 위에 붙여 둔다.
      className={cn(SPEECH_HEIGHT, 'max-lg:sticky max-lg:top-19 max-lg:z-10 max-sm:top-22')}
    >
      <div aria-live='polite' className='flex min-h-0 flex-1 flex-col'>
        {/* 글이 바뀌면 새로 그려, 앞 글을 내려 읽었어도 맨 위부터 보인다. */}
        <div key={heading} data-slot='call-speech' className='min-h-0 flex-1 overflow-y-auto'>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className='text-control font-semibold break-keep wrap-anywhere text-tile-sub outline-none'
          >
            {heading}
          </h2>
          <p className='mt-1 text-section leading-normal font-semibold break-keep wrap-anywhere whitespace-pre-line [@media(min-height:62rem)]:text-title [@media(min-height:62rem)]:leading-normal'>
            {parts.map((part, index) =>
              part.kind === 'blank' ? (
                <span key={index} className='border-b-2 border-dashed border-tile-sub'>
                  {part.text}
                </span>
              ) : (
                part.text
              )
            )}
          </p>
        </div>
      </div>
      <div className='grid auto-cols-fr grid-flow-col gap-2 pt-3'>{actions}</div>
    </FirmTile>
  );
}
