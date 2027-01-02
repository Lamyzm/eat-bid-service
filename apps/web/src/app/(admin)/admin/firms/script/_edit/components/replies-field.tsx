/** @module 책임: 상대가 하는 말과 그때 할 답, 답한 뒤 남길 통화 결과를 적는 칸들을 그린다(#1693). */
'use client';

import { useId, useRef } from 'react';

import { operatorCallScriptLimits as limits, type OperatorCallResult } from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';
import { Field, FieldLabel } from '@/shared/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { useItemMoves } from '../hooks/use-item-moves';
import type { ScriptForm } from '../hooks/use-script-form';
import { EMPTY_REPLY } from '../utils/script-draft';
import { written } from '../utils/written';
import { BlankMenu } from './blank-menu';
import { ItemList } from './item-list';
import { ScriptItem, type ItemActions } from './script-item';

const NO_RESULT = 'none';
const RESULT_CHOICES = { [NO_RESULT]: '정하지 않음', ...CALL_RESULT_TEXT };
type ResultChoice = OperatorCallResult | typeof NO_RESULT;

export function RepliesField({ form }: { readonly form: ScriptForm }) {
  const { list, removed, dropRepeat, moveItem, removeItem, addItem } = useItemMoves({
    move: (from, to) => form.moveFieldValues('replies', from, to),
    remove: (index) => {
      const removed = form.state.values.replies[index];
      void form.removeFieldValue('replies', index);
      return () => {
        if (removed !== undefined) void form.insertFieldValue('replies', index, removed);
      };
    },
    add: () => form.pushFieldValue('replies', EMPTY_REPLY)
  });
  return (
    <form.Subscribe selector={(state) => state.values.replies.length}>
      {(count) => (
        <ItemList
          id='call-script-replies'
          title='상대가 이렇게 말하면'
          listRef={list}
          onPressCapture={dropRepeat}
          addLabel='답 추가'
          full={count >= limits.replies}
          onAdd={addItem}
          removed={removed}
        >
          {Array.from({ length: count }, (_, index) => (
            <ReplyItem
              key={index}
              form={form}
              index={index}
              count={count}
              onMove={moveItem}
              onRemove={removeItem}
            />
          ))}
        </ItemList>
      )}
    </form.Subscribe>
  );
}

interface ReplyItemProps extends ItemActions {
  readonly form: ScriptForm;
  readonly index: number;
  readonly count: number;
}

function ReplyItem({ form, index, count, ...actions }: ReplyItemProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const name = `${index + 1}번 답`;
  return (
    <ScriptItem
      name={name}
      index={index}
      count={count}
      removable
      tools={
        <BlankMenu
          itemName={name}
          target={area}
          onChange={(text) => form.setFieldValue(`replies[${index}].text`, text)}
        />
      }
      {...actions}
    >
      <form.AppField
        name={`replies[${index}].heard`}
        validators={{ onSubmit: written('상대가 하는 말을 적어 주세요') }}
      >
        {(field) => (
          <field.TextField
            label='상대가 하는 말'
            maxLength={limits.heard}
            autoComplete='off'
            className='h-11 bg-panel'
          />
        )}
      </form.AppField>
      <form.AppField
        name={`replies[${index}].text`}
        validators={{ onSubmit: written('답을 적어 주세요') }}
      >
        {(field) => (
          <field.TextareaField
            ref={area}
            label='답'
            maxLength={limits.text}
            className='min-h-20 bg-panel px-4 py-2.5 md:text-control'
          />
        )}
      </form.AppField>
      <form.AppField name={`replies[${index}].result`}>
        {(field) => <ResultSelect value={field.state.value} onValueChange={field.handleChange} />}
      </form.AppField>
    </ScriptItem>
  );
}

/** 고르면 통화할 때 그 답 아래에 통화를 끝내는 단추가 나온다. */
function ResultSelect({
  value,
  onValueChange
}: {
  readonly value: OperatorCallResult | null;
  readonly onValueChange: (value: OperatorCallResult | null) => void;
}) {
  const id = useId();
  return (
    <Field role='presentation'>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        답한 뒤 남길 통화 결과
      </FieldLabel>
      <Select<ResultChoice>
        items={RESULT_CHOICES}
        value={value ?? NO_RESULT}
        onValueChange={(next) => onValueChange(next === null || next === NO_RESULT ? null : next)}
      >
        <SelectTrigger
          id={id}
          aria-labelledby={`${id}-label`}
          className='w-full bg-panel data-[size=default]:h-11'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {(Object.keys(RESULT_CHOICES) as ResultChoice[]).map((choice) => (
            <SelectItem key={choice} value={choice}>
              {RESULT_CHOICES[choice]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
