/**
 * @module 책임: eaT 화면과 그 옆 eatbid 확장 창을 한 브라우저 틀에 나란히 세운 장면 한 장을 만든다. 첫 화면과 사용 방법 네 단계가
 * 같은 장면을 상태만 바꿔 쓴다.
 */
import { BrowserFrame } from './browser-frame';
import './landing.css';
import { EatScreen, type EatView } from './eat-screen';
import { ExtensionPanel, type PanelState } from './extension-panel';

export function EatScene({
  label,
  view,
  panel,
  frame,
  animateDrop = false,
  className
}: {
  readonly label: string;
  readonly view: EatView;
  readonly panel: PanelState;
  readonly frame: 'hero' | 'step';
  readonly animateDrop?: boolean;
  readonly className?: string;
}) {
  return (
    <BrowserFrame
      label={label}
      address='eaT 입찰공고 · 화면 예시'
      withExtension
      frame={frame}
      className={className}
    >
      <div className='flex h-108'>
        <EatScreen view={view} animateDrop={animateDrop} />
        <ExtensionPanel state={panel} />
      </div>
    </BrowserFrame>
  );
}
