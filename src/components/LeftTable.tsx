// src/components/LeftTable.tsx
import React from "react";
import { Task } from "../types";

type LeftTableProps = {
  rows: { task: Task; depth: number; wbs: string }[];
  rowHeight: number;
  selectedId: string | null;
  setSelectedId: (id: string) => void;
  getChildren: (tasks: Task[], id: string | null) => Task[];
  tasks: Task[];
  updateTask: (id: string, patch: Partial<Task>) => void;
  addTask: (partial?: Partial<Task>, parentId?: string | null) => void;
  deleteTask: (id: string) => void;
  toggleCollapse: (id: string) => void;
  parseDate: (s: string) => Date;
  diffDays: (a: Date, b: Date) => number;
  fmtDate: (d: Date) => string;
};

export const LeftTable: React.FC<LeftTableProps> = (props) => {
  const colW = {
    wbs: 56,
    name: 260,
    start: 120,
    end: 120,
    dur: 90,
    assignee: 140,
    prog: 90,
  } as const;

  return (
    <div className="tree table-rows">
      {props.rows.map(({ task, depth, wbs }) => {
        const startD = props.parseDate(task.start);
        const endD = props.parseDate(task.end);
        const duration = props.diffDays(startD, endD) + 1;
        const isAuto =
          task.rollup === "auto" &&
          props.getChildren(props.tasks, task.id).length > 0;

        return (
          <div
            key={task.id}
            className={`row ${props.selectedId === task.id ? "row-selected" : ""}`}
            style={{ height: props.rowHeight }}
            onClick={() => props.setSelectedId(task.id)}
          >
            <div className="cell wbs" style={{ width: colW.wbs }}>
              {wbs}
            </div>

            <div className="cell name" style={{ width: colW.name }}>
              <div style={{ width: depth * 16 }} />
              <button
                className="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  props.toggleCollapse(task.id);
                }}
                title={task.collapsed ? "Развернуть" : "Свернуть"}
              >
                {props.getChildren(props.tasks, task.id).length > 0
                  ? task.collapsed
                    ? "▶"
                    : "▼"
                  : "•"}
              </button>
              <input
                className="title-input"
                value={task.title}
                onChange={(e) =>
                  props.updateTask(task.id, { title: e.target.value })
                }
              />
            </div>

            <div className="cell start" style={{ width: colW.start }}>
              <input
                type="date"
                value={task.start}
                disabled={isAuto}
                onChange={(e) =>
                  props.updateTask(task.id, {
                    start: e.target.value,
                    end: task.milestone ? e.target.value : task.end,
                  })
                }
              />
            </div>

            <div className="cell end" style={{ width: colW.end }}>
              <input
                type="date"
                value={task.end}
                disabled={isAuto || !!task.milestone}
                onChange={(e) =>
                  props.updateTask(task.id, { end: e.target.value })
                }
              />
            </div>

            <div className="cell dur" style={{ width: colW.dur }}>
              <span>{task.milestone ? 0 : duration} дн.</span>
            </div>

            <div className="cell assignee" style={{ width: colW.assignee }}>
              <input
                className="assignee"
                placeholder="Исполнитель"
                value={task.assignee || ""}
                onChange={(e) =>
                  props.updateTask(task.id, { assignee: e.target.value })
                }
              />
            </div>

            <div className="cell prog" style={{ width: colW.prog }}>
              <input
                className="progress"
                type="number"
                min={0}
                max={100}
                value={task.progress ?? 0}
                onChange={(e) =>
                  props.updateTask(task.id, {
                    progress: Math.max(
                      0,
                      Math.min(100, parseInt(e.target.value || "0", 10))
                    ),
                  })
                }
              />
              %
            </div>

            <div className="row-actions">
              <button
                className="icon"
                title="Подзадача"
                onClick={(e) => {
                  e.stopPropagation();
                  props.addTask({}, task.id);
                }}
              >
                ＋
              </button>
              <button
                className="icon"
                title="Веха"
                onClick={(e) => {
                  e.stopPropagation();
                  const d = props.parseDate(task.start);
                  props.updateTask(task.id, {
                    milestone: !task.milestone,
                    end: props.fmtDate(d),
                  });
                }}
              >
                ◆
              </button>
              <button
                className="icon"
                title="Удалить"
                onClick={(e) => {
                  e.stopPropagation();
                  props.deleteTask(task.id);
                }}
              >
                🗑
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};