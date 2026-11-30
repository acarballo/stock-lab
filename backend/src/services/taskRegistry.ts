import type { ScheduledTask } from "node-cron";
import type { TaskName } from "./taskRunner";

export interface RegisteredTask {
  name: TaskName;
  label: string;
  schedule: string;
  scheduledTask?: ScheduledTask;
  nextRun?: () => Date | null;
}

const tasks = new Map<TaskName, RegisteredTask>();

export function registerTask(task: RegisteredTask): void {
  const previous = tasks.get(task.name);
  tasks.set(task.name, { ...previous, ...task });
}

export function getTaskDefinitions(): RegisteredTask[] {
  return [...tasks.values()];
}

export function getTaskNextRun(task: RegisteredTask): Date | null {
  if (task.nextRun) return task.nextRun();
  if (!task.scheduledTask) return null;
  try {
    return task.scheduledTask.getNextRun();
  } catch {
    return null;
  }
}
