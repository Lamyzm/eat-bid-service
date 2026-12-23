/** @module 책임: 화면의 React context를 유지하면서 공통 레이아웃의 안정된 DOM 자리(오른쪽 보조 패널, 위 머리 오른쪽)로 화면의 조각을 옮긴다. */
'use client';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { createPortal } from 'react-dom';

/** `panel`은 본문 옆 보조 패널, `header`는 위 머리의 찾기와 계정 사이, `header-notice`는 찾기 왼쪽의 빈자리다. */
type DockSlotName = 'panel' | 'header' | 'header-notice';
type Hosts = Record<DockSlotName, HTMLElement | null>;
type Slots = {
  hosts: Hosts;
  register: (slot: DockSlotName, host: HTMLElement | null) => void;
};
const Context = createContext<Slots | null>(null);

export function DockSlotsProvider({ children }: { readonly children: ReactNode }) {
  const [hosts, setHosts] = useState<Hosts>({
    panel: null,
    header: null,
    'header-notice': null
  });
  const register = useCallback((slot: DockSlotName, host: HTMLElement | null) => {
    setHosts((current) => (current[slot] === host ? current : { ...current, [slot]: host }));
  }, []);
  const value = useMemo(() => ({ hosts, register }), [hosts, register]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function DockSlotHost({
  slot,
  className
}: {
  readonly slot: DockSlotName;
  readonly className?: string;
}) {
  const register = useContext(Context)?.register;
  const attach = useCallback(
    (host: HTMLDivElement | null) => {
      register?.(slot, host);
    },
    [register, slot]
  );
  return <div ref={attach} data-dock-host={slot} className={className} />;
}

export function DockSlot({
  slot,
  children
}: {
  readonly slot: DockSlotName;
  readonly children?: ReactNode;
}) {
  const host = useContext(Context)?.hosts[slot];
  const [mount] = useState(() =>
    typeof document === 'undefined' ? null : document.createElement('div')
  );
  // Next의 Activity는 화면을 보관하며 Effect를 정리한다. portal의 자리를 함께 떼어야 숨겨진
  // 과거 화면이 전역 폭을 점유하지 않는다. 다시 보이면 같은 노드를 붙여 입력·선택을 보존한다.
  useLayoutEffect(() => {
    if (!host || !mount) return;
    host.appendChild(mount);
    return () => mount.remove();
  }, [host, mount]);
  return host && mount ? createPortal(children, mount) : null;
}

/**
 * 화면이 위 머리에 끼우는 조각이다. 조각은 브라우저가 옮겨 넣으므로 서버가 그린 첫 그림에는 없다. 그래서 표지(`data-header-slot`)를 함께 그리고, 머리는
 * 표지가 있는 동안 정해진 폭을 비워 둔다(workspace-layout.css) — 조각이 들어와도 찾기 칸이 밀리지 않는다. 읽는 동안의 뼈대도 이 부품을 그린다. 화면이 숨으면 셸의 본문 자리가
 * 표지의 `data-shown`을 끈다.
 * 폭 lg 아래의 머리에는 자리가 없어 그리지 않는다. 그 폭에서 어디에 둘지는 화면이 정한다.
 */
export function HeaderSlot({ children }: { readonly children?: ReactNode }) {
  return (
    <>
      <span hidden data-header-slot='' data-shown='on' />
      <DockSlot slot='header'>{children}</DockSlot>
    </>
  );
}
