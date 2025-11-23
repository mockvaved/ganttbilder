// src/plantuml.ts
import type { Task } from "./types";

/**
 * Генерация текста PlantUML Gantt из списка задач.
 * - Экспортирует задачи/вехи
 * - Экспортирует зависимости: legacy deps (FS) и rich links (FS/SS/FF/SF)
 * - Лаг (lag) добавляется как комментарий `// +Nd`
 */
export function toPlantUML(
  tasks: Task[],
  derived: Map<string, { start: string; end: string }>
): string {
  const lines: string[] = ["@startgantt"];
  const name = (t: Task) => `[${(t.title || "").replace(/]/g, ")")}]`;

  // Tasks & milestones
  for (const t of tasks) {
    const span = derived.get(t.id)!;
    if (t.milestone) {
      lines.push(`milestone ${name(t)} happens ${span.start}`);
    } else {
      lines.push(`${name(t)} starts ${span.start} and ends ${span.end}`);
    }
  }

  // Legacy FS deps (backward compatibility with Task.deps)
  for (const to of tasks) {
    for (const fromId of to.deps || []) {
      const from = tasks.find((x) => x.id === fromId);
      if (!from) continue;
      lines.push(`${name(to)} starts after ${name(from)}'s end`);
    }
  }

  // Rich links (FS/SS/FF/SF) with optional lag
  for (const to of tasks) {
    for (const L of to.links || []) {
      const from = tasks.find((x) => x.id === L.fromId);
      if (!from) continue;

      let line = "";
      switch (L.type) {
        case "FS":
          line = `${name(to)} starts after ${name(from)}'s end`;
          break;
        case "SS":
          line = `${name(to)} starts after ${name(from)}'s start`;
          break;
        case "FF":
          line = `${name(to)} ends after ${name(from)}'s end`;
          break;
        case "SF":
          line = `${name(to)} ends after ${name(from)}'s start`;
          break;
      }
      if (L.lag && L.lag !== 0) line += ` // +${L.lag}d`;
      lines.push(line);
    }
  }

  lines.push("@endgantt");
  return lines.join("\n");
}