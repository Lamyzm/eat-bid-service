/** @module 책임: `eaT에서 열기` 곁에 뜨는 말풍선 다섯(확장 더하기, 더했음, 첫 화면을 연 뒤, 번호 복사, 열지 못함)의 글과 그림을 그린다. */
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';
import {
  PopoverArrow,
  PopoverContent,
  PopoverDescription,
  PopoverTitle
} from '@/shared/ui/popover';

import type { Bubble, BubbleKind } from '../utils/bubble';
import type { EatNotice } from '../utils/open-way';
import { ExtensionPicture } from './extension-picture';
import { NoticeNumber } from './notice-number';
import { FOCUS_RING, type OpenButtonPlace } from './open-button-face';

interface BubbleWords {
  readonly title: string;
  readonly detail?: string;
}

const FIND_BY_NUMBER = 'eaT에서 공고번호로 찾아보세요';

// 줄이 `이`와 `공고를` 사이에서 바뀌지 않게 붙여 둔다.
const WORDS = {
  install: { title: '크롬 확장을 추가하면 이\u00a0공고를 바로 열 수 있어요' },
  added: { title: '확장을 추가했어요' },
  front: { title: '공고번호를 복사했어요', detail: 'eaT 공고번호 칸에 붙여 넣으세요' },
  number: { title: 'PC 크롬에서는 이\u00a0공고를 바로 열 수 있어요' },
  failed: { title: '이 공고를 열지 못했어요', detail: FIND_BY_NUMBER }
} as const satisfies Record<BubbleKind, BubbleWords>;

/** 브라우저가 복사를 막았으면 복사했다고 말하지 않고, 찾을 번호가 없는 공고면 번호로 찾으라고 하지 않는다. */
function wordsOf({ kind, copied }: Bubble, hasNumber: boolean): BubbleWords {
  if (kind === 'front' && !copied) return { title: FIND_BY_NUMBER };
  if (kind === 'number' && !copied) return { title: '공고번호를 복사하지 못했어요' };
  if (kind === 'failed' && !hasNumber) return { title: WORDS.failed.title };
  return WORDS[kind];
}

/** `added`는 누를 것이 없는 알림이고, 사용자가 다른 일을 하는 사이에 뜬 말풍선(`quiet`)은 초점이 오지 않으므로 바로 읽어 준다. 나머지는 Base UI의 `dialog`다. */
function roleOf({ kind, quiet }: Bubble): 'status' | 'alert' | undefined {
  if (kind === 'added') return 'status';
  return quiet ? 'alert' : undefined;
}

/** 꼬리가 둥근 모서리(`rounded-summary` 16)에 걸리지 않게 두는 거리다. */
const ARROW_PADDING = 18;

/** 카드의 단추는 화면 맨 아래에 있어 위로, 나머지는 아래로 연다. */
const SIDE = {
  card: { side: 'top', align: 'center' },
  head: { side: 'bottom', align: 'end' },
  row: { side: 'bottom', align: 'end' }
} as const satisfies Record<OpenButtonPlace, object>;

export function OpenBubble({
  place,
  bubble,
  notice,
  onCopy
}: {
  readonly place: OpenButtonPlace;
  readonly bubble: Bubble;
  readonly notice: EatNotice;
  readonly onCopy: () => void;
}) {
  const { title, detail } = wordsOf(bubble, notice.displayBidNo !== null);
  const role = roleOf(bubble);
  const added = bubble.kind === 'added';
  return (
    <PopoverContent
      {...SIDE[place]}
      variant='kit'
      sideOffset={12}
      collisionPadding={12}
      arrowPadding={ARROW_PADDING}
      initialFocus={bubble.quiet ? false : undefined}
      // `undefined`를 넘기면 Base UI가 붙이는 `dialog`까지 지워지므로 있을 때만 준다.
      {...(role === undefined ? {} : { role })}
      data-slot='open-bubble'
      className={cn(
        'max-h-none overflow-visible rounded-summary p-0',
        added ? 'w-max' : 'w-80 max-sm:w-(--available-width)'
      )}
    >
      {/* 꼬리의 안쪽 절반과 그림자는 바로 뒤의 판이 덮는다. */}
      <PopoverArrow className='size-4 rotate-45 rounded-badge bg-panel shadow-float data-[side=bottom]:-top-1.5 data-[side=left]:-right-1.5 data-[side=right]:-left-1.5 data-[side=top]:-bottom-1.5' />
      <div className='relative max-h-(--available-height) overflow-y-auto overscroll-contain rounded-summary bg-panel p-3.5'>
        {bubble.kind === 'install' ? <ExtensionPicture school={notice.school} /> : null}
        <PopoverTitle
          className={cn(
            'px-1.5 text-subhead font-bold text-ink-1',
            bubble.kind === 'install' && 'pt-3'
          )}
        >
          {title}
        </PopoverTitle>
        {detail === undefined ? null : (
          <PopoverDescription className='px-1.5 pt-0.5 text-label text-ink-2'>
            {detail}
          </PopoverDescription>
        )}
        {bubble.kind === 'install' && EXTENSION_STORE_URL !== null ? (
          <a
            href={EXTENSION_STORE_URL}
            target='_blank'
            rel='noopener noreferrer'
            className={cn(
              buttonVariants({ size: 'cta' }),
              FOCUS_RING,
              'mt-3 w-full bg-ink-1 font-bold text-panel hover:bg-ink-2'
            )}
          >
            크롬에 추가
          </a>
        ) : null}
        {added || notice.displayBidNo === null ? null : (
          <NoticeNumber bidNo={notice.displayBidNo} copied={bubble.copied} onCopy={onCopy} />
        )}
      </div>
    </PopoverContent>
  );
}
