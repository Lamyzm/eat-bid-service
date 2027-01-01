/**
 * @module 책임: 링크를 누른 것이 지금 탭에서 열라는 뜻인지 가린다. 새 탭·새 창·내려받기(⌘·Ctrl·Shift·Alt·가운데 단추)는 브라우저에 맡긴다.
 */
type Press = Pick<MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'button'>;

export function opensHere(press: Press): boolean {
  return !(press.metaKey || press.ctrlKey || press.shiftKey || press.altKey || press.button !== 0);
}
