/**
 * @module 책임: Web의 모든 입력 폼이 쓰는 TanStack Form 틀(useAppForm)과, 값·오류·제출 상태를 그 폼에서 읽어 shadcn Field로 그리는
 * 칸·틀·제출 부품을 소유한다(ADR 0023, #868). 날 `<form>`과 `@tanstack/react-form` import는 이 파일에만 있다(`form-owner` 검사).
 */
'use client';

import { createFormHook, createFormHookContexts } from '@tanstack/react-form';
import { useId, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import { Field, FieldDescription, FieldError, FieldLabel } from './field';
import { Input } from './input';
import { LoadingButton, type LoadingButtonProps } from './loading-button';
import { Textarea } from './textarea';

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts();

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

/**
 * 칸 하나의 이름표·입력·설명·오류를 잇는 id와 상태다. 이름표는 `htmlFor`, 설명과 오류는 `aria-describedby`로 입력에 묶여야 낭독기가
 * 칸에 들어설 때 함께 읽는다. 화면이 칸을 직접 그릴 때(고름 칩·달력)도 이 hook으로 같은 연결을 쓴다.
 */
export function useFieldWiring(description: boolean) {
  const field = useFieldContext<unknown>();
  const id = useId();
  const messages = fieldMessages(field.state.meta.errors);
  const invalid = messages.length > 0;
  const describedBy = [description ? `${id}-description` : null, invalid ? `${id}-error` : null]
    .filter((value): value is string => value !== null)
    .join(' ');
  return {
    inputId: `${id}-input`,
    labelId: `${id}-label`,
    descriptionId: `${id}-description`,
    errorId: `${id}-error`,
    messages,
    invalid,
    describedBy: describedBy === '' ? undefined : describedBy
  };
}

/**
 * 틀린 칸의 이름표는 오류색이다. Field는 색을 상속으로 바꾸므로, 화면이 이름표 색(`text-ink-2`)을 직접 주면 그 칸만 빨개지지 않는다.
 * 어느 화면이든 같은 꼴로 보이도록 이름표에 직접 단다.
 */
const INVALID_LABEL = 'group-data-[invalid=true]/field:text-destructive';

interface FieldFrameProps {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  /** 칸 틀(Field)의 클래스다. `className`은 입력에 그대로 간다. */
  readonly fieldClassName?: string;
  readonly labelClassName?: string;
}

type TextFieldProps = FieldFrameProps &
  Omit<
    ComponentProps<typeof Input>,
    'id' | 'name' | 'value' | 'onChange' | 'onBlur' | 'aria-invalid' | 'aria-describedby'
  >;

/**
 * 한 줄 글 칸이다. 값은 폼이 소유하고, 고치면 그 칸의 제출 오류가 지워진다(TanStack Form의 onSubmit 오류 해제).
 * `field.handleBlur`는 잇지 않는다. blur 검증기가 없는 칸은 떠나기만 해도 그 해제가 돌아, 첫 틀린 칸에서 다음 칸으로 옮기는 순간
 * 고치지 않은 오류 글이 사라진다(form-core FieldApi.validate). 칸 떠남을 쓰는 검증이 생기면 그때 잇는다.
 */
function TextField({
  label,
  description,
  fieldClassName,
  labelClassName,
  ...input
}: TextFieldProps) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(description !== undefined);
  return (
    <Field data-invalid={wiring.invalid || undefined} className={fieldClassName}>
      <FieldLabel
        id={wiring.labelId}
        htmlFor={wiring.inputId}
        className={cn(INVALID_LABEL, labelClassName)}
      >
        {label}
      </FieldLabel>
      <Input
        {...input}
        id={wiring.inputId}
        name={field.name}
        value={field.state.value}
        aria-invalid={wiring.invalid || undefined}
        aria-describedby={wiring.describedBy}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      {description === undefined ? null : (
        <FieldDescription id={wiring.descriptionId}>{description}</FieldDescription>
      )}
      <FieldError id={wiring.errorId} errors={wiring.messages} />
    </Field>
  );
}

type TextareaFieldProps = FieldFrameProps &
  Omit<
    ComponentProps<typeof Textarea>,
    'id' | 'name' | 'value' | 'onChange' | 'onBlur' | 'aria-invalid' | 'aria-describedby'
  >;

/** 여러 줄 글 칸이다. */
function TextareaField({
  label,
  description,
  fieldClassName,
  labelClassName,
  ...textarea
}: TextareaFieldProps) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(description !== undefined);
  return (
    <Field data-invalid={wiring.invalid || undefined} className={fieldClassName}>
      <FieldLabel
        id={wiring.labelId}
        htmlFor={wiring.inputId}
        className={cn(INVALID_LABEL, labelClassName)}
      >
        {label}
      </FieldLabel>
      <Textarea
        {...textarea}
        id={wiring.inputId}
        name={field.name}
        value={field.state.value}
        aria-invalid={wiring.invalid || undefined}
        aria-describedby={wiring.describedBy}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      {description === undefined ? null : (
        <FieldDescription id={wiring.descriptionId}>{description}</FieldDescription>
      )}
      <FieldError id={wiring.errorId} errors={wiring.messages} />
    </Field>
  );
}

interface FormFrameProps extends Omit<ComponentProps<'form'>, 'onSubmit' | 'noValidate'> {
  /**
   * 제출이 막히면 첫 틀린 글 칸으로 초점을 옮긴다. 오류 글이 칸 아래에 떠도 초점이 단추에 남으면 낭독기 사용자는 무엇을 고칠지 모른다.
   * 고름 칩처럼 이름 있는 입력이 없는 칸만 틀리면 옮길 곳이 없어 그대로 둔다.
   */
  readonly focusInvalid?: boolean;
}

/**
 * 폼의 날 `<form>`이다. 브라우저 검증 말풍선 대신 우리 오류 글을 쓰므로 `noValidate`를 늘 켜고, 제출은 TanStack Form의
 * `handleSubmit`(검증 → onSubmit)만 탄다.
 */
function FormFrame({ focusInvalid = true, children, ...props }: FormFrameProps) {
  const form = useFormContext();
  return (
    <form
      {...props}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const element = event.currentTarget;
        void form.handleSubmit().then(() => {
          if (!focusInvalid || form.state.isValid) return;
          // 오류 표시(aria-invalid)는 다음 그리기에서 붙으므로 한 frame 뒤에 찾는다.
          requestAnimationFrame(() => {
            element.querySelector<HTMLElement>('[name][aria-invalid="true"]')?.focus();
          });
        });
      }}
    >
      {children}
    </form>
  );
}

type SubmitButtonProps = Omit<LoadingButtonProps, 'type'>;

/** 제출 단추다. 폼의 제출(onSubmit이 돌려준 promise)이 끝날 때까지 처리 중으로 보이고, 화면이 따로 아는 처리 중(`loading`)도 합친다. */
function SubmitButton({ loading = false, ...props }: SubmitButtonProps) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(submitting) => <LoadingButton {...props} type='submit' loading={loading || submitting} />}
    </form.Subscribe>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextareaField },
  formComponents: { FormFrame, SubmitButton }
});

export { useFieldContext, useFormContext };
