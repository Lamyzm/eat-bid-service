/**
 * @module 책임: 토스트로 알리는 결과의 유일한 입구다. 토스트는 누른 자리가 이미 사라진 뒤에도 알려야 하는 결과(로그인 시작 실패·
 * 요청 실패)에만 쓰고, 복사됨·저장됨처럼 누른 자리에서 보이는 결과는 그 자리가 말한다(#240). `sonner`를 import하는 곳은 이
 * 파일과 토스트 틀(`sonner.tsx`) 둘뿐이며 architecture:check가 지킨다.
 */
import { toast } from 'sonner';

/**
 * 같은 `id`는 한 장으로 겹쳐 쌓이지 않는다. `description`은 상태 사전의 둘째 줄(할 일)이다 — 제목과 이어 붙여 한 문장으로 만들지 않고
 * 토스트의 둘째 줄로 둔다(state-words §1 결정 4 "무슨 일 + 할 일" 두 줄).
 */
export function notifyFailure(
  message: string,
  options?: { readonly id?: string; readonly description?: string }
): void {
  toast.error(message, {
    ...(options?.id === undefined ? {} : { id: options.id }),
    ...(options?.description === undefined ? {} : { description: options.description })
  });
}
