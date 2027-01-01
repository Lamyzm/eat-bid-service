/** @module 책임: 넣을 공고의 칸이 고를 읽기 상태의 꼴을 정한다. 화면은 이것을 `switch`로만 고르고 조회의 boolean을 다시 조합하지 않는다. */
export type ReadState<Value> =
  | { readonly kind: 'pending' }
  | {
      readonly kind: 'ready';
      readonly value: Value;
      /** 사업장을 바꾸는 동안 앞 숫자를 보이는 중이다. */
      readonly refreshing: boolean;
    }
  | {
      readonly kind: 'failed';
      /** 무엇을 못 읽었는지다. 없으면 그 자리의 이름으로 말한다. */
      readonly subject?: string;
      readonly retry: () => void;
    };

/** 값은 따로 받고 읽기가 어떻게 끝났는지만 본다. 못 읽은 것과 정말 없는 것을 갈라야 하는 자리가 쓴다. */
export type ReadEnd =
  | { readonly kind: 'pending' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'failed'; readonly retry: () => void };
