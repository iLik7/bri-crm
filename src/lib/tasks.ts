import type { TaskItem } from "@/components/tasks";

export const TASK_SELECT =
  "id, title, due_date, done, assignee:profiles!tasks_assigned_to_fkey(full_name), contact:contacts(id, full_name)";

export function toTaskItems(rows: Record<string, unknown>[] | null): TaskItem[] {
  return (rows ?? []).map((t) => ({
    id: t.id as string,
    title: t.title as string,
    due_date: t.due_date as string | null,
    done: t.done as boolean,
    assignee: (t.assignee as { full_name: string } | null)?.full_name ?? null,
    contact: t.contact as { id: string; full_name: string } | null,
  }));
}

