/**
 * @module 책임: 답을 받기 전에 클라이언트가 연결을 끊은 일을 계산이 읽는 취소 신호로 옮기고, 그 신호로 멈춘 실행을 결함과 가른다(#1451).
 *
 * 화면은 기간을 바꾸거나 다른 화면으로 가면 앞 요청을 끊는다. 신호가 없으면 서버는 아무도 받지 않을 답을 끝까지 계산하며 다음 요청을 늦춘다.
 */
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Response } from "express";

/** 답을 받기 전에 떠나 우리가 신호를 끊은 응답이다. */
const abandoned = new WeakSet<Response>();

/** 답을 다 보내기 전에 연결이 닫히면 끊기는 신호다. 인가가 끝나기 전에 이미 떠났으면 처음부터 끊긴 신호다. */
export function disconnectSignalOf(response: Response): AbortSignal {
  const controller = new AbortController();
  // `close`는 답을 다 보낸 뒤에도 온다.
  const stop = () => {
    if (response.writableFinished) return;
    abandoned.add(response);
    controller.abort();
  };
  if (response.destroyed) stop();
  else response.once("close", stop);
  return controller.signal;
}

/** 긴 계산을 부르는 operation이 `EffectRunner`에 넘길 취소 신호다. 읽기에만 쓴다. 쓰기는 중간에 멈추지 않고 끝내야 한다. */
export const DisconnectSignal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AbortSignal => disconnectSignalOf(context.switchToHttp().getResponse<Response>()),
);

/**
 * 클라이언트가 떠나 `EffectRunner`가 멈춘 실행인가다. 연결이 닫혔는지만 보면 신호를 받지 않는 operation의 `AbortError`와, 실행이 끝난 뒤 응답을 만들다
 * 난 오류가 조용히 사라진다. 신호를 끊은 뒤 실행 안에서 난 오류는 runner가 모두 `AbortError`로 바꾸므로 여기서도 가르지 못한다.
 */
export function stoppedByDisconnect(error: unknown, response: Response): boolean {
  return abandoned.has(response) && error instanceof Error && error.name === "AbortError";
}
