/** @module 책임: operation 계약의 응답 schema로 나가는 값을 검사해 계약 밖 필드가 응답에 새지 않게 500으로 닫는다. */
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  NestInterceptor,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { mergeMap, Observable } from "rxjs";
import { LongComputation } from "../event-loop/long-computation";
import type { StandardSchema } from "./standard-schema.pipe";

const responseSchemaKey = "eatbid:response-schema";

export const ResponseSchema = (schema: StandardSchema): MethodDecorator => SetMetadata(responseSchemaKey, schema);

/**
 * 응답이 계약과 다르다는 결함이다. 공개 code는 다른 500과 같은 `INTERNAL_ERROR`이고(전역 필터가 500의 하위 이유를 내보내지
 * 않는다), 원인 자리는 defect 로그의 class 이름으로만 가린다.
 */
export class ResponseSchemaViolation extends InternalServerErrorException {
  constructor() {
    super({ code: "INTERNAL_ERROR" });
  }
}

export async function validateResponse<T>(value: unknown, schema: StandardSchema<T>): Promise<T> {
  const result = await schema["~standard"].validate(value);
  if (result.issues !== undefined) {
    // 잘못된 내부 객체를 그대로 보내는 것은 데이터 유출이므로 응답 경계는 500으로 fail-closed한다.
    throw new ResponseSchemaViolation();
  }
  return result.value;
}

@Injectable()
export class ResponseSchemaInterceptor implements NestInterceptor {
  constructor(private readonly reflector = new Reflector()) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const schema = this.reflector.getAllAndOverride<StandardSchema | undefined>(responseSchemaKey, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!schema) return next.handle();
    return next.handle().pipe(mergeMap(async (value) => {
      const work = new LongComputation();
      const body = await validateResponse(value, schema);
      // 검사가 긴 응답은 뒤이어 글자로 바꾸는 일도 길다. 한 번에 이어서 다른 요청을 붙들지 않게 사이에서 차례를 준다(#1451).
      if (work.due()) await work.turn();
      return body;
    }));
  }
}
