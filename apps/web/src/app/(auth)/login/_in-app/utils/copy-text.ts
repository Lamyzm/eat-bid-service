/** @module 책임: 앱 안의 브라우저에서도 글을 복사한다. 새 복사 기능을 막는 앱에서는 옛 방법으로 한 번 더 하고, 둘 다 안 되면 안 됐다고 답한다(#1443). */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyTheOldWay(text);
  }
}

/** 안드로이드 앱 안의 웹 화면은 `navigator.clipboard`를 권한 없음으로 거절하는 일이 많다. 이 방법은 사라질 예정이지만 그런 곳에서 아직 된다. */
function copyTheOldWay(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;opacity:0';
  const focused = document.activeElement;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}
