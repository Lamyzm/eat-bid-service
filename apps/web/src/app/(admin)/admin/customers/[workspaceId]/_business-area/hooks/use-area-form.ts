/**
 * @module 책임: 넣을 지역 창의 폼 하나를 정의하고 지역 저장 명령에 잇는다 — 고른 지역은 TanStack Form이, 보내는 중·실패는 명령이 가지며
 * 저장하면 그 사업장 지역과 변경 이력을 새로 읽게 한다(ADR 0023, #884).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import type { EligibilityArea } from '@/api/eligibility-areas';
import { operatorQueryKeys, setOperatorBusinessAreas } from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { useAppForm } from '@/shared/ui/form';

import { sameAreas } from '../utils/present-area';

export interface AreaFormValues {
  readonly picked: readonly EligibilityArea[];
}

export function useAreaForm(input: {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  /** 지금 운영자가 정한 지역이다. 창을 열 때 폼을 이 값으로 다시 채운다. */
  readonly current: readonly EligibilityArea[];
  /** 저장되면 부른다(창 닫기). 실패는 창 안에 글로 남는다. */
  readonly onSaved: () => void;
}) {
  const client = useQueryClient();
  const save = useSingleMutation({
    mutationFn: (codeValueIds: readonly string[]) =>
      setOperatorBusinessAreas(input.workspaceId, input.registeredBusinessId, codeValueIds),
    onSuccess: async (response) => {
      client.setQueryData(operatorQueryKeys.customerBusinessAreas(input.workspaceId), response);
      // 바꾼 지역은 고객 변경 이력 판에 한 줄로 남는다(#689). 창을 닫는 일은 그 다시 읽기를 기다리지 않는다.
      void client.invalidateQueries({
        queryKey: operatorQueryKeys.customerChanges(input.workspaceId)
      });
      // 함께 넣은 고객은 두 사업장의 넣을 지역이 겹친 공고로 센다. 지역이 바뀌면 옛 수가 된다.
      void client.invalidateQueries({
        queryKey: operatorQueryKeys.customerShared(input.workspaceId)
      });
      await client.invalidateQueries({ queryKey: operatorQueryKeys.businessAreas() });
      input.onSaved();
    }
  });
  const form = useAppForm({
    defaultValues: { picked: input.current } as AreaFormValues,
    onSubmit: ({ value }) => {
      // 바뀐 것이 없으면 단추가 꺼져 있다. 키보드로 낸 제출도 같은 판정으로 막는다.
      if (sameAreas(value.picked, input.current)) return;
      save.mutate(value.picked.map((area) => area.codeValueId));
    }
  });
  return { form, save };
}
