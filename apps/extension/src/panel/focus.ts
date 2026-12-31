/**
 * @module 책임: 패널을 통째로 다시 그려도 키보드 초점이 이어지게, 초점이 있던 부품을 이름(`data-testid`)으로 기억하고 돌려주고 버리는 일을
 * 소유한다. 기억은 뿌리의 `data-focus-wanted` 하나뿐이다.
 */

/** 맨 위 판의 제목이다. 부품 이름이 없어 따로 부른다. */
const TITLE = 'hero-title';

/** 초점이 있거나 돌려받기로 한 부품의 이름이다. 사용자가 다른 부품으로 옮겼으면 그쪽을 따른다. */
function wantedFocus(root: HTMLElement): string | undefined {
  const active = root.ownerDocument.activeElement;
  if (active === null || active === root.ownerDocument.body) return root.dataset.focusWanted;
  if (!root.contains(active)) return undefined;
  return active.matches('.hero h2') ? TITLE : (active as HTMLElement).dataset.testid;
}

/** 통째로 다시 그리기 직전에 부른다. 지금 초점이 있는 부품의 이름을 뿌리에 적어 둔다. */
export function rememberFocus(root: Element): void {
  const element = root as HTMLElement;
  const wanted = wantedFocus(element);
  if (wanted === undefined) delete element.dataset.focusWanted;
  else element.dataset.focusWanted = wanted;
}

/** 누르면 화면이 바뀌어 사라지는 단추다. 다시 생기지 않으므로 이어 줄 자리를 따로 정한다. */
const LEAVING_BUTTONS: ReadonlySet<string> = new Set(['panel-retry', 'panel-today-retry', 'panel-sign-in', 'panel-setup', 'panel-register', 'panel-switch-account']);

/** 제목에 초점을 둔 뒤 공고 기록이 늦게 와 판이 갈리면 새 제목으로 다시 잇는다. */
const TO_TITLE: ReadonlySet<string> = new Set([TITLE, ...LEAVING_BUTTONS]);

/**
 * 다시 시도나 로그인, 사이트에서 할 일이 끝나 그 단추가 없으면 바뀐 판의 제목으로 잇는다. 넣기 단추로 바로 보내지 않는다 — Enter를 누르고 있으면 되풀이된 키가
 * 넣기까지 누른다(ADR 0077 조건 1, 사용자가 누를 때만). 제목 다음 Tab이 그 판의 첫 단추다. 불러오는 중에는 기억만 한다.
 */
function nextTitle(root: Element, wanted: string): HTMLElement | null {
  if (!TO_TITLE.has(wanted)) return null;
  const title = root.querySelector<HTMLElement>('main:not([data-state="checking"]) .hero h2');
  title?.setAttribute('tabindex', '-1');
  return title;
}

/**
 * 다시 그리며 사라진 초점을 새로 그린 같은 부품에 돌려준다. 부품이 잠깐 없는 화면(불러오는 중)이면 다시 생길 때까지 기억만 한다. 패널이
 * 초점을 갖지 않은 동안에도 기억만 한다 — 사장님이 eaT 칸에 치는 사이 패널이 다시 그려져도 초점을 가져오지 않는다.
 */
export function giveFocusBack(root: Element): void {
  const { dataset, ownerDocument } = root as HTMLElement;
  if (dataset.focusWanted === undefined || !ownerDocument.hasFocus()) return;
  const target = root.querySelector<HTMLElement>(`button[data-testid="${dataset.focusWanted}"]:not(:disabled)`) ?? nextTitle(root, dataset.focusWanted);
  if (target === null) return;
  delete dataset.focusWanted;
  target.focus({ preventScroll: true });
}

const VALUE_BUTTONS: ReadonlySet<string | undefined> = new Set(['panel-fill', 'panel-copy', ...TO_TITLE]);

/** 공고나 사업장이 바뀌면 앞의 넣기·복사에 있던 초점과, 값이 오면 제목으로 이어질 초점은 버린다. 돌려주면 새 공고나 새 사업장의 넣기가 Enter 한 번 앞에 놓인다. */
export function dropValueFocus(root: Element): void {
  const element = root as HTMLElement;
  if (!VALUE_BUTTONS.has(wantedFocus(element))) return;
  delete element.dataset.focusWanted;
  (element.ownerDocument.activeElement as HTMLElement | null)?.blur();
}
