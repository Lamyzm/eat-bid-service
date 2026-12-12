/**
 * @module 책임: 폼 틀(`@/shared/ui/form`)이 칸을 잇고 틀린 제출 뒤 초점·알림을 고를 때 쓰는 React 없는 판정 — 오류 목록 맞추기,
 * describedby id 잇기, 첫 틀린 칸 찾기, 설명 글 읽기 — 을 소유한다(#868, #874 순수 판단 층).
 */

/** Field의 `FieldError`가 읽는 꼴이다. 검증기가 글(string)을 돌려주든 Zod issue(`{ message }`)를 돌려주든 같은 꼴로 맞춘다. */
export type FieldMessage = { readonly message?: string };

/** 칸 하나의 오류 목록이다. 비어 있으면 그 칸은 틀리지 않았다. */
export function fieldMessages(errors: readonly unknown[]): FieldMessage[] {
  return errors.flatMap((error): FieldMessage[] => {
    if (typeof error === 'string') return error === '' ? [] : [{ message: error }];
    if (
      error !== null &&
      typeof error === 'object' &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return [{ message: error.message }];
    }
    return [];
  });
}

/** 비지 않은 id만 띄어 이은 `aria-describedby` 값이다. 하나도 없으면 속성을 두지 않는다. */
export function joinIds(...ids: readonly (string | undefined)[]): string | undefined {
  const joined = ids.filter((value) => value !== undefined && value !== '').join(' ');
  return joined === '' ? undefined : joined;
}

/** 초점을 받을 첫 틀린 칸이다. 칩 줄(radiogroup)이면 고른 칩, 없으면 첫 칩이 받는다 — 줄 자체는 초점을 받지 않는다. */
export function firstInvalid(form: HTMLFormElement): HTMLElement | null {
  const target = form.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (target === null || target.getAttribute('role') !== 'radiogroup') return target;
  return (
    target.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ??
    target.querySelector<HTMLElement>('[role="radio"]')
  );
}

/**
 * 칸의 설명(aria-describedby) 가운데 오류 글이다. 이미 초점이 있는 칸에서 낸 틀린 제출은 이 글을 알림 줄로 한 번 읽힌다. 저장 시각 같은
 * 설명까지 이으면 귀로는 "확인해 주세요 … 저장"처럼 두 사실이 한 문장으로 들리므로, 오류 글(`field-error`)이 있으면 그것만 읽는다.
 */
export function describedText(element: HTMLElement): string {
  const owner = element.closest('[aria-describedby]') ?? element;
  const described = (owner.getAttribute('aria-describedby') ?? '').split(' ').flatMap((id) => {
    const target = id === '' ? null : document.getElementById(id);
    return target === null ? [] : [target];
  });
  const errors = described.filter((target) => target.dataset.slot === 'field-error');
  return (errors.length > 0 ? errors : described)
    .map((target) => target.textContent ?? '')
    .join(' ')
    .trim();
}
