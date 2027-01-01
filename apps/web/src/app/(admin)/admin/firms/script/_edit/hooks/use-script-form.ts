/** @module 책임: 고치는 중인 통화 대본의 값을 폼 하나가 갖게 하고, 저장하지 않은 채 창을 닫으려 하면 브라우저가 묻게 한다(#1693). */
'use client';

import { useEffect, useState } from 'react';

import type { OperatorCallScript } from '@/api/operator-calls';
import { useAppForm } from '@/shared/ui/form';

import { scriptDraft } from '../utils/script-draft';

interface ScriptFormOptions {
  /** 고치기 시작한 대본이다. 처음 쓰면 null이다. */
  readonly script: OperatorCallScript | null;
  readonly onSubmit: (script: OperatorCallScript) => void;
}

export function useScriptForm({ script, onSubmit }: ScriptFormOptions) {
  const [defaultValues] = useState(() => scriptDraft(script));
  const form = useAppForm({ defaultValues, onSubmit: ({ value }) => onSubmit(value) });
  useEffect(() => {
    const ask = (leaving: BeforeUnloadEvent) => {
      if (!form.state.isDefaultValue) leaving.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [form]);
  return form;
}

export type ScriptForm = ReturnType<typeof useScriptForm>;
