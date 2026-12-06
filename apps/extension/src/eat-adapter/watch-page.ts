/**
 * @module 책임: eaT 화면이 다시 그려질 때 읽기가 실제로 바뀐 경우에만 알리는 감시를 소유한다. eaT는 한 페이지 안에서 화면을 바꿔
 * 끼우므로(Nexacro) 주소가 그대로여도 공고와 로그인 업체가 바뀐다.
 */
import { sameReading, type EatPageReading } from '../judge/eat-page';
import { readEatPage } from './read-page';

/**
 * 글자 바뀜까지 본다. 바뀐 읽기만 알린다 — Nexacro는 마우스만 움직여도 DOM을 고치므로 바뀔 때마다 알리면 패널이 Server를
 * 쉬지 않고 부른다. 돌려준 함수로 감시를 끈다.
 */
export function watchEatPage(document: Document, onChange: (reading: EatPageReading) => void): () => void {
  let last = readEatPage(document);
  let scheduled = false;
  // DOM 고침이 몰려도 읽기는 한 화면 그림(프레임)에 한 번만 한다. 고칠 때마다 자리 셋을 찾으면 eaT 화면이 무거워진다.
  const frame = (callback: () => void) => (document.defaultView?.requestAnimationFrame ?? ((run: () => void) => queueMicrotask(run)))(callback);
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    frame(() => {
      scheduled = false;
      const next = readEatPage(document);
      if (sameReading(last, next)) return;
      last = next;
      onChange(next);
    });
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}
