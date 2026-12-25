/** @module 책임: 읽은 값이 앞서와 같으면 앞서 준 그 객체를 다시 준다. 읽을 때마다 새 객체가 나와도 듣는 쪽이 바뀐 것으로 보지 않는다. */
export function steady<Value>(
  read: () => Value,
  isSame: (left: Value, right: Value) => boolean
): () => Value {
  let last: { readonly value: Value } | null = null;
  return () => {
    const value = read();
    if (last === null || !isSame(last.value, value)) last = { value };
    return last.value;
  };
}
