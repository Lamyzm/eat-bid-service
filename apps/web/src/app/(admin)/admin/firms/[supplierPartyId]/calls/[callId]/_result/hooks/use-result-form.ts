/** @module 책임: 통화 결과 칸에 적은 값과 저장하기 전의 확인을 소유한다. 대본과 결과 칸을 오가도 적은 것이 남는다(#1693). */
'use client';

import { useState } from 'react';

import type { OperatorCallResult, RecordOperatorCallResultCommand } from '@/api/operator-calls';
import { useAppForm } from '@/shared/ui/form';

import { dayForResult, emptyDraft, resultCommand, type ResultDraft } from '../utils/result-draft';

/** 저장한 뒤 갈 곳이다. 누른 저장 단추가 정한다. */
export type AfterSave = 'next-call' | 'list';

interface ResultFormValues extends ResultDraft {
  readonly to: AfterSave;
}

interface ResultFormOptions {
  /** 이 통화 전에 잡아 둔, 아직 지나지 않은 다시 연락할 날이다. */
  readonly promised: string | null;
  readonly today: string;
  readonly onSubmit: (
    command: RecordOperatorCallResultCommand,
    to: AfterSave,
    /** 다시 연락할 날을 잡을 수 없다는 답을 받으면 부른다. 나머지 칸은 그대로 둔다. */
    clearDay: () => void
  ) => void;
}

export function useResultForm({ promised, today, onSubmit }: ResultFormOptions) {
  // 통화 재료는 통화하는 동안에도 다시 읽는다. 처음 값을 따라 바꾸면 적던 칸이 비워진다.
  const [defaultValues] = useState<ResultFormValues>(() => ({
    ...emptyDraft(promised, today),
    to: 'list'
  }));
  const form = useAppForm({
    defaultValues,
    onSubmit: ({ value }) => {
      const command = resultCommand(value);
      if (command !== null) onSubmit(command, value.to, clearDay);
    }
  });
  const clearDay = () => form.setFieldValue('day', { on: null, picked: false });
  return {
    form,
    /** 결과를 고르면 그 결과에 맞는 다시 연락할 날도 함께 잡힌다. */
    pickResult: (result: OperatorCallResult) => {
      form.setFieldValue('result', result);
      form.setFieldValue('day', (day) => dayForResult(day, result, promised, today));
    }
  };
}

export type ResultForm = ReturnType<typeof useResultForm>;
