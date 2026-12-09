/**
 * @module 책임: 브라우저가 인터넷에 이어져 있는지(`navigator.onLine`)를 구독한다. 끊김을 서버 장애와 가르는 판단의 원천이고, 서버
 * 렌더에서는 이어져 있다고 본다 — 서버가 응답을 만들었다면 그 순간 요청은 닿았다.
 */
'use client';
import { useSyncExternalStore } from 'react';

const subscribe = (notify: () => void) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};
const snapshot = () => navigator.onLine;
const serverSnapshot = () => true;

/**
 * `navigator.onLine`이 거짓이면 확실히 끊긴 것이고, 참이라고 해서 서버에 닿는다는 보장은 없다. 그래서 거짓일 때만 오프라인으로 말하고
 * 나머지 실패는 서버 쪽 실패로 둔다(state-words §3.1 "429·5xx·시간 초과는 하나로, 오프라인은 따로").
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
