/** @module 책임: 같은 이름을 거듭 보내는 query를 배열로 받는 입력 꼴을 소유한다. */
import { z } from "zod";

/** query 한 값도 배열로 편다. 같은 이름을 거듭 보내는 꼴과 한 번 보내는 꼴을 같게 받는다. */
export const repeated = <Item extends z.ZodType>(item: Item, max: number) => z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(item).min(1).max(max),
);
