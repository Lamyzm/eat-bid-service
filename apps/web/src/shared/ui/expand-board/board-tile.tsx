/**
 * @module 책임: 펼침판의 칸 하나 — 색 바탕, 제목, 칸 전체를 덮는 누름 단추(열리면 `✕`), 기본 내용과 펼친 내용의 자리 — 를 그리고 여닫을 때의
 * 움직임과 초점을 맡는다. 무엇을 보일지는 칸 폴더가 `children`과 `full`로 준다. `full`이 없으면 누름 단추가 없는, 펼치지 않는 칸이다. 펼친 내용을 열 때
 * 받는 칸은 `LazyTile`로 그린다(#1236).
 */
'use client';

import { useEffect, useId, useRef, type ReactElement, type ReactNode, type RefObject } from 'react';

import { cn } from '@/shared/lib/cn';
import { SETTLE_CURVE } from '@/shared/lib/settle-curve';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';
import { Icons } from '@/shared/ui/icons';
import { m, type Transition } from '@/shared/ui/motion';
import { SectionBoundary } from '@/shared/ui/section-boundary';

import { useBoard } from './expand-board';
import { FullPlace } from './full-place';
import { FaceSkeleton } from './tile-skeleton';
import { useCoverFocus } from './use-cover-focus';

/** 칸 바탕이다. 색의 뜻은 부르는 화면이 정한다 — 청록 eatbid, 호박 실제 낙찰, 파랑 내 사업장, 회색 그 밖(screen-system). */
export type TileTone = 'blue' | 'sky' | 'teal' | 'amber' | 'grey';

/** 자리와 크기가 함께 바뀌는 시간이다. */
const MOVE: Transition = { layout: { type: 'tween', duration: 0.32, ease: SETTLE_CURVE } };

/**
 * 크기가 바뀌는 동안 Motion이 모서리를 되돌려 그리려면 반경을 px 숫자로 인라인 style에 줘야 한다. 클래스나 rem으로 주면 늘어난 모서리가 보인다. 그래서 이
 * 반경은 창 크기 규칙을 따르지 않고, 안쪽 자료 판의 반경도 함께 px다(`expand-board.css`). 칸 안의 것은 `inherit`으로 이 값을 받는다.
 */
const CORNER = { borderRadius: 24 } as const;

/**
 * 누름 단추의 자리다. 기본 모습에서는 칸 전체를 덮고, 펼치면 오른쪽 위 `✕` 하나만 남는다. 같은 단추라 여닫아도 초점이 그대로다. 바탕은 표지(`+`·`✕`)만
 * 갖는다 — Button의 올림 색이 칸 전체에 깔리지 않게 되돌린다. 전환은 비킨 칸이 떠오를 때 단추를 제자리에 두는 데 쓴다(`expand-board.css`).
 */
const TOGGLE =
  'absolute border-0 bg-transparent p-0 text-inherit hover:bg-transparent hover:text-inherit focus-visible:ring-0 focus-visible:outline-solid aria-expanded:bg-transparent aria-expanded:text-inherit';
const TOGGLE_WHOLE =
  'inset-0 z-1 block h-auto w-auto rounded-[inherit] transition-[translate] duration-(--motion-duration-enter) ease-(--motion-easing-standard) focus-visible:outline-3 focus-visible:-outline-offset-6 focus-visible:outline-tile-ink';
const TOGGLE_CLOSE =
  'top-4.5 right-4.5 z-3 size-11 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--tile-close-ring) lg:top-5.5 lg:right-5.5';

/** 실패했을 때 `{무엇}을 불러오지 못했어요`의 무엇이다. 바로 위에 칸 제목이 있어 제목을 되풀이하지 않는다 — 좁은 칸에서 단추까지 다 보이는 길이다. */
const SUBJECT = '내용';

export interface BoardTileProps {
  /** 주소(`?open=`)에 적히는 이름이다. 한 판에서 겹치지 않는 영문 소문자로 짓는다. */
  readonly id: string;
  /** 칸 제목이자 읽기 도구가 읽는 이름이다. */
  readonly title: string;
  /** 펼쳤을 때의 제목이다(`이번 달 낙찰` → `날짜별 내 결과`). 없으면 같은 제목이 남는다. 읽기 도구의 칸 이름은 늘 `title`이다. */
  readonly fullTitle?: string;
  readonly tone: TileTone;
  /** 펼쳤을 때 자료 판을 넓히고 설명을 좁힌다(큰 그림·표처럼 자료가 주인공일 때). 설명은 숫자 하나에 두 줄까지다. */
  readonly wideSheet?: boolean;
  /** 펼치면 왼쪽 설명 없이 자료 판만 칸을 채운다(열이 많은 표). 칸 제목은 눈에 보이지 않으므로 자료 판의 제목이 이름을 말한다. */
  readonly sheetOnly?: boolean;
  /** 휴대폰에서 펼치면 설명과 자료를 위아래로 이어 붙여 칸 전체를 한 번에 스크롤한다. 자료 판만 스크롤하면 표가 서너 줄만 보이는 칸이 쓴다. */
  readonly phoneFlow?: boolean;
  /** 펼친 내용이다(`TileFull`). 열려 있을 때만 그린다. 펼쳐 볼 것이 없는 칸(번호 적기, 아직 값이 없는 칸)은 주지 않는다 — `+`가 사라지고 눌러도 커지지 않는다. `조건 && <Full />`은 빈 칸을 펼치므로 형에서 막는다. */
  readonly full?: ReactElement | null;
  /** 칸에 마우스를 올리거나 초점이 오면 부른다. 펼친 내용을 미리 받는 자리다. */
  readonly onIntent?: () => void;
  /** 기본 모습을 받는 동안의 뼈대다. 숫자 한 줄이 아닌 칸이 준다. 옆으로 밀려났을 때 기본 모습과 높이가 같아야 제목이 밀리지 않는다. */
  readonly skeleton?: ReactElement;
  /** 기본 모습이다(`TileNumber`·`TileCaption`·`TileFigure`). */
  readonly children: ReactNode;
}

export function BoardTile({
  id,
  title,
  fullTitle = title,
  tone,
  wideSheet = false,
  sheetOnly = false,
  phoneFlow = false,
  full,
  onIntent,
  skeleton = <FaceSkeleton />,
  children
}: BoardTileProps) {
  const board = useBoard();
  const canExpand = full != null;
  const isOpen = canExpand && board.openId === id;
  const isBase = board.baseId === id;
  const contentId = useId();
  const tile = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useCoverFocus(isOpen && !isBase, tile);
  // 바탕 칸은 사용자가 닫는 것이 아니라 다른 칸이 열려 비켜난다. 초점은 새로 연 칸의 것이다.
  useToggleFocus(isOpen && !isBase, toggle);
  return (
    <m.section
      ref={tile}
      layout
      layoutDependency={board.openId}
      transition={MOVE}
      style={CORNER}
      aria-label={title}
      data-slot='board-tile'
      data-tile={id}
      data-tile-tone={tone}
      data-expanded={isOpen || undefined}
      data-base={isBase || undefined}
      data-wide-sheet={wideSheet || undefined}
      data-sheet-only={sheetOnly || undefined}
      data-phone-flow={phoneFlow || undefined}
    >
      {/* 크기가 바뀌는 바탕 안에서 글자가 늘어나지 않게, 내용은 자리만 따라가는 층에 둔다. */}
      <m.div
        layout='position'
        layoutDependency={board.openId}
        transition={MOVE}
        data-slot='tile-body'
      >
        {/* 접힌 제목은 사업장 이름일 수 있어 굴리지 않는다. */}
        <h2 data-slot='tile-title'>
          {isOpen ? <FlowText roll='digits'>{fullTitle}</FlowText> : title}
        </h2>
        {/* 단추가 내용보다 앞에 있어야 펼친 뒤 Tab이 펼친 내용으로 들어간다. */}
        {canExpand && !(isBase && isOpen) ? (
          <Button
            ref={toggle}
            variant='ghost'
            interaction='quiet'
            data-slot='tile-toggle'
            className={cn(TOGGLE, isOpen ? TOGGLE_CLOSE : TOGGLE_WHOLE)}
            aria-label={title}
            aria-expanded={isOpen}
            aria-controls={contentId}
            onPointerEnter={isOpen ? undefined : onIntent}
            onFocus={isOpen ? undefined : onIntent}
            onClick={(event) => {
              // 두 번 눌러 여는 습관이 있으면 둘째 누름이 방금 연 칸을 닫는다. 이어진 누름은 처음 하나만 받는다.
              if (event.detail > 1) return;
              if (isOpen) board.close();
              else board.open(id);
            }}
          >
            <span data-slot='tile-mark'>
              {isOpen ? (
                <Icons.close aria-hidden className='size-5' strokeWidth={2.4} />
              ) : (
                <Icons.add aria-hidden className='size-4.5' strokeWidth={2.4} />
              )}
            </span>
          </Button>
        ) : null}
        {isOpen ? (
          <FullPlace id={contentId} subject={SUBJECT}>
            {full}
          </FullPlace>
        ) : (
          <div id={contentId} data-slot='tile-face'>
            <SectionBoundary subject={SUBJECT} skeleton={skeleton}>
              {children}
            </SectionBoundary>
          </div>
        )}
      </m.div>
    </m.section>
  );
}

/**
 * 칸을 여닫으면 초점이 그 칸의 단추에 남는다. 단추는 여닫아도 같은 요소라 단추를 눌렀으면 초점이 그대로다. 펼친 내용 안에 초점이 있었거나 빈 바탕을 눌러
 * 닫을 때, 접힌 내용 안의 단추(`나머지 4곳`)로 열 때는 누른 것이 사라져 초점이 이 칸을 감싼 요소(body나 본문)로 떨어지므로 그때만 옮긴다 — 다른 칸이나
 * 메뉴로 간 초점은 빼앗지 않는다.
 */
function useToggleFocus(isOpen: boolean, toggle: RefObject<HTMLButtonElement | null>) {
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const button = toggle.current;
    if (wasOpen.current !== isOpen && document.activeElement?.contains(button))
      button?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen, toggle]);
}
