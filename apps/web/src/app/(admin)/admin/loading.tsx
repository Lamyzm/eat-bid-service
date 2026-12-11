/** @module 책임: 할 일 route가 처음 열릴 때 같은 틀의 뼈대 하나를 보인다. */
import { TasksScreenSkeleton } from './_components/tasks-screen-skeleton';

export default function Loading() {
  return <TasksScreenSkeleton />;
}
