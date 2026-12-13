/**
 * @module 책임: 화면의 칸 하나(와이어의 점선 칸)를 `<Suspense>` 하나와 오류 경계 하나로 묶는 틀을 소유한다. 그 칸만 따로 불러오고
 * 따로 실패하며, 실패해도 칸이 차지하던 높이를 지켜 아래 칸을 밀지 않는다(web redesign 01 §1.3).
 *
 * 예상된 실패(404·403·이용권 없음·빈 목록)는 이 경계가 아니라 로더 `{ kind }` union이 맡는다(apps/web AGENTS "화면 상태"). 이 경계가
 * 받는 것은 화면이 할 말이 없는 실패(5xx·시간 초과·계약 위반)와 세션 끝(401)뿐이다.
 */
'use client';

import { useRouter } from 'next/navigation';
import {
  Component,
  Suspense,
  useCallback,
  useRef,
  useTransition,
  type ErrorInfo,
  type ReactNode
} from 'react';

import { ReadFailure } from './empty-state';
import { isSignInRequired, requireSignIn } from './state-page-signal';

/**
 * 경계가 받은 실패의 갈래다. 세션 끝은 칸 하나의 일이 아니라 화면 전체의 일이라 칸에 `불러오지 못했어요`를 그리지 않고 전체 화면
 * `page.sign-in`으로 넘긴다. 그 밖은 모두 `block.read-failed`다 — 경계까지 온 실패는 화면이 따로 할 말이 없다는 뜻이다.
 */
export type SectionFailure = { readonly kind: 'sign-in' } | { readonly kind: 'read-failed' };

export function sectionFailureOf(error: unknown): SectionFailure {
  return isSignInRequired(error) ? { kind: 'sign-in' } : { kind: 'read-failed' };
}

type CatcherProps = {
  readonly renderFailure: (failure: SectionFailure, reset: () => void) => ReactNode;
  readonly children: ReactNode;
};

type CatcherState = { readonly failure: SectionFailure | null };

/**
 * React 오류 경계는 아직 class로만 만든다. `react-error-boundary`를 들이지 않는 까닭은 쓰는 기능이 잡기·풀기 둘뿐이라서다(01 §1.3).
 */
class SectionCatcher extends Component<CatcherProps, CatcherState> {
  override state: CatcherState = { failure: null };

  static getDerivedStateFromError(error: unknown): CatcherState {
    return { failure: sectionFailureOf(error) };
  }

  override componentDidCatch(error: unknown, _info: ErrorInfo): void {
    // 신호는 렌더가 아니라 커밋 뒤에 켠다. 렌더 중에 바깥 상태를 바꾸면 React가 같은 렌더를 다시 돌릴 때 두 번 켜진다.
    if (isSignInRequired(error)) requireSignIn();
  }

  readonly reset = (): void => this.setState({ failure: null });

  override render(): ReactNode {
    const { failure } = this.state;
    return failure === null ? this.props.children : this.props.renderFailure(failure, this.reset);
  }
}

type SectionBoundaryProps = {
  /** 무엇을 못 불러왔는지다(`명단`, `공고`). 제목은 사전이 `{무엇}을 불러오지 못했어요`로 만든다. */
  readonly subject: string;
  /** 이 칸의 뼈대다. 실제 칸과 같은 줄 수·열 폭이어야 들어올 때 아래가 밀리지 않는다. */
  readonly skeleton: ReactNode;
  /**
   * `다시 시도`가 할 일이다. 없으면 서버 화면을 다시 받는다(`router.refresh`) — 칸 대부분은 RSC가 그리므로 다시 부를 query가 없다.
   */
  readonly onRetry?: () => void;
  readonly children: ReactNode;
};

/**
 * 칸 하나의 틀. 실패 덩이는 보이지 않게 남긴 뼈대와 같은 grid 칸에 겹쳐 그린다 — 칸 크기를 뼈대가 정하므로 불러오는 중에서 실패로
 * 바뀌어도 아래 칸이 움직이지 않는다(흔들림 0). 다 그린 뒤 실패하면 칸은 뼈대 크기가 되므로, 뼈대는 실제 칸과 같은 줄 수·열 폭이어야
 * 하고 실패 덩이(제목 한 줄과 단추)보다 작지 않아야 한다. 크기를 JS로 재지 않는다(`js-viewport-measure`).
 */
export function SectionBoundary({ subject, skeleton, onRetry, children }: SectionBoundaryProps) {
  const router = useRouter();
  const frameRef = useRef<HTMLDivElement>(null);
  const [refreshing, startTransition] = useTransition();

  const retry = useCallback(
    (reset: () => void) => {
      // 서버 화면을 다시 받는 동안 또 누르면 같은 요청이 겹친다.
      if (refreshing) return;
      // 실패 덩이가 사라지면 초점이 body로 떨어진다. 칸 틀로 옮겨 다시 그린 칸을 같은 자리에서 읽게 한다.
      const settle = () => {
        reset();
        frameRef.current?.focus();
      };
      if (onRetry !== undefined) {
        settle();
        onRetry();
        return;
      }
      // 서버 화면을 다시 받은 뒤에 경계를 푼다. 먼저 풀면 아직 바뀌지 않은 RSC가 같은 오류를 한 번 더 던진다(Next error 경계 안내).
      startTransition(() => {
        router.refresh();
        settle();
      });
    },
    [onRetry, refreshing, router]
  );

  return (
    <div ref={frameRef} tabIndex={-1} data-slot='section-boundary' className='outline-none'>
      <SectionCatcher
        renderFailure={(failure, reset) => (
          <div data-failed={failure.kind} className='grid'>
            {/* 자리만 잡는 뼈대다. 보이지도, 읽히지도, 초점을 받지도 않는다. */}
            <div aria-hidden inert className='invisible col-start-1 row-start-1'>
              {skeleton}
            </div>
            {/* 세션 끝은 전체 화면 `page.sign-in`이 위를 덮으므로 칸에는 자리만 남긴다. */}
            {failure.kind === 'read-failed' ? (
              <div className='col-start-1 row-start-1 self-start'>
                <ReadFailure subject={subject} onRetry={() => retry(reset)} />
              </div>
            ) : null}
          </div>
        )}
      >
        <Suspense fallback={skeleton}>{children}</Suspense>
      </SectionCatcher>
    </div>
  );
}
