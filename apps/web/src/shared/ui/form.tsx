/**
 * @module 책임: Web의 모든 입력 폼이 쓰는 TanStack Form 틀(useAppForm)과, 값·오류·제출 상태를 그 폼에서 읽어 shadcn Field로 그리는
 * 칸·틀·제출 부품을 소유한다(ADR 0023, #868). 날 `<form>`과 `@tanstack/react-form` import는 이 파일에만 있다(`form-owner` 검사).
 */
'use client';

import { createFormHook, createFormHookContexts } from '@tanstack/react-form';
import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode
} from 'react';

import { cn } from '@/shared/lib/cn';
import {
  describedText,
  fieldMessages,
  firstInvalid,
  joinIds,
  type FieldMessage
} from '@/shared/lib/form-wiring';

import { Field, FieldDescription, FieldError, FieldLabel } from './field';
import { Input } from './input';
import { LoadingButton, type LoadingButtonProps } from './loading-button';
import { Textarea } from './textarea';

export { fieldMessages, type FieldMessage };

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts();

/**
 * 칸 하나의 이름표·입력·설명·오류를 잇는 id와 상태다. 이름표는 `htmlFor`, 설명과 오류는 `aria-describedby`로 입력에 묶여야 낭독기가
 * 칸에 들어설 때 함께 읽는다. 화면이 칸을 직접 그릴 때(고름 칩·달력)도 이 hook으로 같은 연결을 쓴다.
 */
export function useFieldWiring(description: boolean) {
  const field = useFieldContext<unknown>();
  const id = useId();
  const messages = fieldMessages(field.state.meta.errors);
  const invalid = messages.length > 0;
  // 오류를 설명보다 먼저 잇는다 — 틀렸을 때 낭독기가 저장 시각 같은 설명보다 고칠 것을 먼저 말하게 한다.
  const describedBy = [invalid ? `${id}-error` : null, description ? `${id}-description` : null]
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

/**
 * 제출이 막혔을 때 폼이 초점을 첫 틀린 칸으로 옮기는가다. 옮기면 낭독기는 그 칸의 설명(aria-describedby)으로 오류를 읽으므로, 오류 글까지
 * 알림(role=alert)으로 내면 같은 글을 두 번 듣고, 여러 알림이 초점 이동에 끊기기도 한다. 그래서 옮기는 폼은 오류 글을 알림으로 내지 않고
 * "초점 + 설명" 한 길로만 읽힌다. 옮기지 않는 폼만 알림으로 낸다.
 */
const MovesFocusContext = createContext(true);

/**
 * 칸 하나의 오류 글이다. 화면이 칸을 직접 그릴 때(고름 칩)도 이 부품을 쓰고, 그 id를 칩 줄의 `describedBy`와 `invalid`에 이어야 폼이
 * 초점을 칩으로 옮겼을 때 오류가 읽힌다.
 */
export function FormFieldError(props: ComponentProps<typeof FieldError>) {
  const movesFocus = useContext(MovesFocusContext);
  return <FieldError {...props} role={movesFocus ? undefined : 'alert'} />;
}

interface FieldFrameProps {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  /** 칸 틀(Field)의 클래스다. `className`은 입력에 그대로 간다. */
  readonly fieldClassName?: string;
  readonly labelClassName?: string;
  /** 칸과 한 줄에 서는 단추(저장·비우기)다. 오류 글은 이 줄 아래에 선다. */
  readonly actions?: ReactNode;
  /** 칸 밖에 있는 글(폼 아래 실패 줄)도 이 칸의 설명으로 읽힐 때 그 id다. */
  readonly describedBy?: string;
}

/**
 * 이름표·입력·단추 줄·설명·오류를 한 꼴로 세운다. Field의 이름 없는 group 역할은 presentation으로 뗀다 — 칸 하나를 감싼 group은 낭독기가 "그룹"만 한 번
 * 더 말하게 한다.
 */
function FieldShell({
  frame,
  wiring,
  children
}: {
  readonly frame: FieldFrameProps;
  readonly wiring: ReturnType<typeof useFieldWiring>;
  readonly children: ReactNode;
}) {
  return (
    <Field
      role='presentation'
      data-invalid={wiring.invalid || undefined}
      className={frame.fieldClassName}
    >
      <FieldLabel
        id={wiring.labelId}
        htmlFor={wiring.inputId}
        className={cn(INVALID_LABEL, frame.labelClassName)}
      >
        {frame.label}
      </FieldLabel>
      {/* 입력은 늘 한 겹 감싼다. Field(세로)의 `*:w-full`은 바로 아래 자식에 걸려, 입력에 준 폭(`w-40`)을 이긴다. */}
      <div className='flex items-center gap-2'>
        {children}
        {frame.actions}
      </div>
      {frame.description === undefined ? null : (
        <FieldDescription id={wiring.descriptionId}>{frame.description}</FieldDescription>
      )}
      <FormFieldError id={wiring.errorId} errors={wiring.messages} />
    </Field>
  );
}

type FrameKeys = keyof FieldFrameProps;
type OwnedKeys =
  | 'id'
  | 'name'
  | 'value'
  | 'onChange'
  | 'onBlur'
  | 'aria-invalid'
  | 'aria-describedby';

type TextFieldProps = FieldFrameProps & Omit<ComponentProps<typeof Input>, OwnedKeys | FrameKeys>;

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
  actions,
  describedBy,
  ...input
}: TextFieldProps) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(description !== undefined);
  const frame = { label, description, fieldClassName, labelClassName, actions };
  return (
    <FieldShell frame={frame} wiring={wiring}>
      <Input
        {...input}
        id={wiring.inputId}
        name={field.name}
        value={field.state.value}
        aria-invalid={wiring.invalid || undefined}
        aria-describedby={joinIds(wiring.describedBy, describedBy)}
        onChange={(event) => field.handleChange(event.target.value)}
      />
    </FieldShell>
  );
}

type TextareaFieldProps = FieldFrameProps &
  Omit<ComponentProps<typeof Textarea>, OwnedKeys | FrameKeys>;

/** 여러 줄 글 칸이다. */
function TextareaField({
  label,
  description,
  fieldClassName,
  labelClassName,
  actions,
  describedBy,
  ...textarea
}: TextareaFieldProps) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(description !== undefined);
  const frame = { label, description, fieldClassName, labelClassName, actions };
  return (
    <FieldShell frame={frame} wiring={wiring}>
      <Textarea
        {...textarea}
        id={wiring.inputId}
        name={field.name}
        value={field.state.value}
        aria-invalid={wiring.invalid || undefined}
        aria-describedby={joinIds(wiring.describedBy, describedBy)}
        onChange={(event) => field.handleChange(event.target.value)}
      />
    </FieldShell>
  );
}

interface FormFrameProps extends Omit<ComponentProps<'form'>, 'onSubmit' | 'noValidate'> {
  /**
   * 제출이 막히면 첫 틀린 글 칸으로 초점을 옮긴다. 오류 글이 칸 아래에 떠도 초점이 단추에 남으면 낭독기 사용자는 무엇을 고칠지 모른다.
   * 고름 칩처럼 이름 있는 입력이 없는 칸만 틀리면 옮길 곳이 없어 그대로 둔다.
   */
  readonly focusInvalid?: boolean;
  /**
   * 다른 저장이 진행 중이라 이 폼이 지금 제출되면 안 될 때다. 검증보다 먼저 막는다 — 검증이 먼저 돌면 아무것도 저장하지 않을 제출에
   * 오류 글과 초점 이동만 생긴다.
   */
  readonly blocked?: boolean;
}

/**
 * 폼의 날 `<form>`이다. 브라우저 검증 말풍선 대신 우리 오류 글을 쓰므로 `noValidate`를 늘 켜고, 제출은 TanStack Form의
 * `handleSubmit`(검증 → onSubmit)만 탄다.
 */
function FormFrame({ focusInvalid = true, blocked = false, children, ...props }: FormFrameProps) {
  const form = useFormContext();
  const [announcement, setAnnouncement] = useState('');
  return (
    <MovesFocusContext.Provider value={focusInvalid}>
      <form
        {...props}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (blocked) return;
          setAnnouncement('');
          const element = event.currentTarget;
          void form.handleSubmit().then(() => {
            if (!focusInvalid || form.state.isValid) return;
            // 오류 표시(aria-invalid)는 다음 그리기에서 붙으므로 한 frame 뒤에 찾는다.
            requestAnimationFrame(() => {
              const target = firstInvalid(element);
              if (target === null) return;
              if (target !== document.activeElement) {
                target.focus();
                return;
              }
              // 이미 그 칸에서 Enter를 눌렀다면 초점이 움직이지 않아 아무것도 다시 읽히지 않는다. 오류 글을 알림 줄로 한 번 읽힌다.
              // 같은 글이 이어 와도 다시 읽히도록 비운 뒤 다음 frame에 채운다.
              setAnnouncement('');
              const text = describedText(target);
              requestAnimationFrame(() => setAnnouncement(text));
            });
          });
        }}
      >
        {children}
        {/* 읽을 글이 있을 때만 그린다. 글을 담고 새로 붙는 알림은 낭독기가 읽고, 늘 붙어 있는 빈 알림은 다른 알림과 섞인다. */}
        {announcement === '' ? null : (
          <p role='alert' className='sr-only'>
            {announcement}
          </p>
        )}
      </form>
    </MovesFocusContext.Provider>
  );
}

type SubmitButtonProps = Omit<LoadingButtonProps, 'type'>;

/**
 * 제출 단추다. 처리 중은 화면이 아는 저장 상태(`loading`)만 따른다. 폼의 `isSubmitting`은 검증하는 동안에도 켜져, 틀린 제출에서도
 * "처리 중"이 잠깐 읽힌다(form-core FormApi.handleSubmit).
 */
function SubmitButton(props: SubmitButtonProps) {
  return <LoadingButton {...props} type='submit' />;
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextareaField },
  formComponents: { FormFrame, SubmitButton }
});

export { useFieldContext, useFormContext };
