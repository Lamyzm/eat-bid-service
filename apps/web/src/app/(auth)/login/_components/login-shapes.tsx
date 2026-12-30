/** @module 책임: 로고의 세 모양(타일·막대·네모)을 화면 크기로 키워 깐다. 막대가 로그인 칸, 네모가 그림 창이 되고 창 안에 무엇을 둘지는 부르는 쪽이 정한다. */
import type { ComponentProps, Ref } from 'react';

interface LoginShapesProps extends Omit<ComponentProps<'div'>, 'className'> {
  /** 로고가 막대 안에서부터 펼쳐지는지다. 다 펼쳐지면 `onUnfolded`를 부르고, 부르는 쪽이 이 값을 내린다. */
  readonly unfolds?: boolean;
  readonly onUnfolded?: () => void;
  /** 펼쳐지는 덩이다. 부르는 쪽이 붙기 전에 이미 다 펼쳐졌는지 볼 때 쓴다. */
  readonly shapesRef?: Ref<HTMLDivElement>;
}

export function LoginShapes({
  unfolds = false,
  onUnfolded,
  shapesRef,
  children,
  ...pane
}: LoginShapesProps) {
  return (
    <div
      ref={shapesRef}
      data-unfolds={unfolds ? '' : undefined}
      onAnimationEnd={
        onUnfolded &&
        ((event) => {
          if (event.target === event.currentTarget) onUnfolded();
        })
      }
      className='login-shapes'
    >
      <div className='login-tile' />
      <div className='login-sheet' />
      <div {...pane} className='login-window'>
        {children}
      </div>
    </div>
  );
}
