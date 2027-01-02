/** @module 책임: 통화에서 차례대로 하는 말의 제목과 글을 적는 칸들을 그린다(#1693). */
'use client';

import { useRef, type Ref } from 'react';

import { operatorCallScriptLimits as limits } from '@/api/operator-calls';

import { useItemMoves } from '../hooks/use-item-moves';
import type { ScriptForm } from '../hooks/use-script-form';
import { EMPTY_STEP } from '../utils/script-draft';
import { written } from '../utils/written';
import { BlankMenu } from './blank-menu';
import { ItemList } from './item-list';
import { ScriptItem, type ItemActions } from './script-item';

interface StepsFieldProps {
  readonly form: ScriptForm;
  readonly headingRef: Ref<HTMLHeadingElement>;
}

export function StepsField({ form, headingRef }: StepsFieldProps) {
  const { list, removed, dropRepeat, moveItem, removeItem, addItem } = useItemMoves({
    move: (from, to) => form.moveFieldValues('steps', from, to),
    remove: (index) => {
      const removed = form.state.values.steps[index];
      void form.removeFieldValue('steps', index);
      return () => {
        if (removed !== undefined) void form.insertFieldValue('steps', index, removed);
      };
    },
    add: () => form.pushFieldValue('steps', EMPTY_STEP)
  });
  return (
    <form.Subscribe selector={(state) => state.values.steps.length}>
      {(count) => (
        <ItemList
          id='call-script-steps'
          title='통화 순서'
          headingRef={headingRef}
          listRef={list}
          onPressCapture={dropRepeat}
          addLabel='할 말 추가'
          full={count >= limits.steps}
          onAdd={addItem}
          removed={removed}
        >
          {Array.from({ length: count }, (_, index) => (
            <StepItem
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

interface StepItemProps extends ItemActions {
  readonly form: ScriptForm;
  readonly index: number;
  readonly count: number;
}

function StepItem({ form, index, count, ...actions }: StepItemProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const name = `${index + 1}번 할 말`;
  return (
    <ScriptItem
      name={name}
      index={index}
      count={count}
      removable={count > 1}
      tools={
        <BlankMenu
          itemName={name}
          target={area}
          onChange={(text) => form.setFieldValue(`steps[${index}].text`, text)}
        />
      }
      {...actions}
    >
      <form.AppField
        name={`steps[${index}].title`}
        validators={{ onSubmit: written('제목을 적어 주세요') }}
      >
        {(field) => (
          <field.TextField
            label='제목'
            maxLength={limits.title}
            autoComplete='off'
            className='h-11 bg-panel'
          />
        )}
      </form.AppField>
      <form.AppField
        name={`steps[${index}].text`}
        validators={{ onSubmit: written('할 말을 적어 주세요') }}
      >
        {(field) => (
          <field.TextareaField
            ref={area}
            label='할 말'
            maxLength={limits.text}
            className='min-h-24 bg-panel px-4 py-2.5 md:text-control'
          />
        )}
      </form.AppField>
    </ScriptItem>
  );
}
