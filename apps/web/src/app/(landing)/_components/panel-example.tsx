/**
 * @module 책임: 좁은 창에서 브라우저 틀 없이 eatbid 확장 창만 보일 때, 그것이 그림이라는 표시('화면 예시')를 머리에 붙여 세운다.
 * 표시가 없으면 그림 속 파란 단추가 진짜 시작하기 단추 바로 아래에서 눌릴 것처럼 보인다.
 */
import { ExtensionPanel, type PanelState } from './extension-panel';

export function PanelExample({
  label,
  state
}: {
  readonly label: string;
  readonly state: PanelState;
}) {
  return (
    <div
      role='img'
      aria-label={label}
      className='overflow-hidden rounded-panel border border-line text-label md:hidden'
    >
      <div aria-hidden>
        <p className='border-b border-line bg-press px-3.5 py-2 text-ink-2'>
          eatbid 창 · 화면 예시
        </p>
        <ExtensionPanel state={state} withBar={false} className='w-full' />
      </div>
    </div>
  );
}
