/** @module 책임: 화면의 React context를 유지하면서 공통 레이아웃의 안정된 DOM 자리(오른쪽 보조 패널, 위 머리 오른쪽)로 화면의 조각을 옮긴다. */
'use client';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react';
import { createPortal } from 'react-dom';

/** `panel`은 본문 옆 보조 패널, `header`는 위 머리의 찾기와 계정 사이, `header-notice`는 찾기 왼쪽의 빈자리다. */
type DockSlotName = 'panel' | 'header' | 'header-notice';

/**
 * 자리를 context 값에 담지 않고 구독하게 한다. 자리는 셸이 붙는 순간 생기는데, 그때 화면은 아직 다 오지 않았을 수 있다. 그때 화면 위의 context 값이 급하게
 * 바뀌면 React는 서버가 그린 화면을 버리고 처음부터 새로 그려, 이미 읽고 있던 화면이 통째로 바뀐다(#1289). 다 온 뒤에 이어받기를 앞당기는 일은 셸의
 * `HydrateTogether`가 맡는다.
 */
interface HostStore {
  readonly read: (slot: DockSlotName) => HTMLElement | null;
  readonly register: (slot: DockSlotName, host: HTMLElement | null) => void;
  readonly subscribe: (notify: () => void) => () => void;
}

function createHostStore(): HostStore {
  const hosts = new Map<DockSlotName, HTMLElement>();
  const readers = new Set<() => void>();
  return {
    read: (slot) => hosts.get(slot) ?? null,
    register: (slot, host) => {
      if (host === null) hosts.delete(slot);
      else hosts.set(slot, host);
      for (const notify of readers) notify();
    },
    subscribe: (notify) => {
      readers.add(notify);
      return () => readers.delete(notify);
    }
  };
}

/** 셸 밖에 놓은 화면이다. 자리가 생기지 않는다. */
const NO_SHELL: HostStore = {
  read: () => null,
  register: () => undefined,
  subscribe: () => () => undefined
};
const Context = createContext<HostStore>(NO_SHELL);

export function DockSlotsProvider({ children }: { readonly children: ReactNode }) {
  const [store] = useState(createHostStore);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function DockSlotHost({
  slot,
  className
}: {
  readonly slot: DockSlotName;
  readonly className?: string;
}) {
  const { register } = useContext(Context);
  const attach = useCallback(
    (host: HTMLDivElement | null) => register(slot, host),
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
  const { read, subscribe } = useContext(Context);
  const host = useSyncExternalStore(
    subscribe,
    () => read(slot),
    () => null
  );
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
