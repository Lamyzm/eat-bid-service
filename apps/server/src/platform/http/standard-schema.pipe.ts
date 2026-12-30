/** @module 책임: 들어온 값을 계약 schema로 검증해 예상한 400으로 거절하고, 틀린 칸을 알리기로 한 요청이면 그 칸 이름만 예외에 싣는다. */
import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";

export interface StandardSchema<TOutput = unknown> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => StandardResult<TOutput> | Promise<StandardResult<TOutput>>;
  };
}

type StandardIssue = { readonly message: string; readonly path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> };
type StandardResult<T> = { readonly value: T; readonly issues?: undefined }
  | { readonly value?: undefined; readonly issues: readonly StandardIssue[] };

@Injectable()
export class StandardSchemaPipe<TOutput = unknown> implements PipeTransform<unknown, Promise<TOutput>> {
  constructor(private readonly schema: StandardSchema<TOutput>) {}

  async transform(value: unknown): Promise<TOutput> {
    // 이 경계는 transport 모양만 검증하며 인증·인가나 도메인 판단을 대신하지 않는다.
    const result = await this.schema["~standard"].validate(value);
    if (result.issues !== undefined) throw this.rejection(result.issues);
    return result.value;
  }

  protected rejection(issues: readonly StandardIssue[]): BadRequestException {
    return new BadRequestException({
      code: "VALIDATION_ERROR",
      issues: issues.map((issue) => ({ message: issue.message, path: issue.path ?? [] })),
    });
  }
}

/**
 * 어느 칸이 틀렸는지 응답에 싣기로 계약이 정한 요청의 400이다. 전역 필터는 예외 본문을 버리므로, 응답에 나가도 되는 값임을 타입으로 알린다.
 * 싣는 것은 계약이 정한 칸 이름뿐이고 사용자가 보낸 key나 값은 싣지 않는다.
 */
export class InvalidFieldsException extends BadRequestException {
  constructor(readonly invalidFields: readonly string[]) {
    super({ code: "VALIDATION_ERROR" });
  }
}

/** 틀린 칸을 `fields` 순서로 모아 거절한다. 틀린 곳이 그 칸들이 아니면(깨진 본문, 모르는 칸) 칸 이름 없는 400이다. */
@Injectable()
export class FieldReportingSchemaPipe<TOutput = unknown> extends StandardSchemaPipe<TOutput> {
  constructor(schema: StandardSchema<TOutput>, private readonly fields: readonly string[]) {
    super(schema);
  }

  protected override rejection(issues: readonly StandardIssue[]): BadRequestException {
    const reported = new Set(issues.map(({ path }) => {
      const head = path?.[0];
      return typeof head === "object" ? head.key : head;
    }));
    const invalidFields = this.fields.filter((field) => reported.has(field));
    return invalidFields.length === 0 ? super.rejection(issues) : new InvalidFieldsException(invalidFields);
  }
}
