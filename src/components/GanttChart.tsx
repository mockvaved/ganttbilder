// src/components/GanttChart.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Task, Link } from "../types";
import {
  addDays,
  clamp,
  diffDays,
  fmtDate,
  parseDate,
  startOfMonth,
  startOfWeek,
} from "../utils";

type Row = { task: Task; depth: number; wbs: string };

export function GanttChart(props: {
  tasks: Task[];
  rows: Row[];
  derived: Map<string, { start: string; end: string }>;
  scale: "day" | "week";
  dayWidth: number;
  setDayWidth: (f: (n: number) => number) => void;
  rowHeight: number;
  selectedId: string | null;
  setSelectedId: (id: string) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  addTask: (partial?: Partial<Task>, parentId?: string | null) => void;
  depType: Link["type"];
  depLag: number;
  addLink: (fromId: string, toId: string, type: Link["type"], lag?: number) => void;
}) {
  const unitDays = props.scale === "day" ? 1 : 7;

  // Горизонтальные границы шкалы
  const minDate = useMemo(() => {
    if (props.tasks.length === 0) return parseDate(fmtDate(new Date()));
    const raw = props.tasks.reduce(
      (min, t) => {
        const s = parseDate(props.derived.get(t.id)!.start);
        return s < min ? s : min;
      },
      parseDate(props.derived.get(props.tasks[0].id)!.start)
    );
    return props.scale === "week" ? startOfWeek(raw) : startOfMonth(raw);
  }, [props.tasks, props.derived, props.scale]);

  const maxDate = useMemo(() => {
    if (props.tasks.length === 0) return parseDate(fmtDate(new Date()));
    return props.tasks.reduce(
      (max, t) => {
        const e = parseDate(props.derived.get(t.id)!.end);
        return e > max ? e : max;
      },
      parseDate(props.derived.get(props.tasks[0].id)!.end)
    );
  }, [props.tasks, props.derived]);

  const totalUnits = Math.max(
    30 / unitDays,
    Math.ceil((diffDays(minDate, addDays(maxDate, 5)) + 1) / unitDays)
  );
  const xForDate = (d: Date) =>
    Math.floor(diffDays(minDate, d) / unitDays) * props.dayWidth;

  const chartWidth = totalUnits * props.dayWidth;

  // Dragging / creating / linking state
  type DragState =
    | { kind: "move"; id: string; startX: number; origStart: Date; origEnd: Date }
    | { kind: "resize-left"; id: string; startX: number; origStart: Date }
    | { kind: "resize-right"; id: string; startX: number; origEnd: Date }
    | { kind: "create"; startX: number; rowIndex: number }
    | null;

  const [drag, setDrag] = useState<DragState>(null);
  const [tempCreate, setTempCreate] =
    useState<null | { startX: number; endX: number; rowIndex: number }>(null);
  const [linkDrag, setLinkDrag] =
    useState<null | { fromId: string; x: number; y: number }>(null);

  const chartRef = useRef<HTMLDivElement | null>(null);

  // Zoom по Ctrl+колесу
  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -6 : 6;
        props.setDayWidth((d) => clamp(d + delta, 16, 120));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel as any);
  }, []);

  // Глобальные mousemove/mouseup для drag и линковки
  useEffect(() => {
    if (!drag && !linkDrag) return;

    const onMove = (e: MouseEvent) => {
      if (!chartRef.current) return;
      const rect = chartRef.current.getBoundingClientRect();
      const x =
        e.clientX - rect.left + chartRef.current.scrollLeft; // учёт прокрутки
      const dx = Math.round((x - (drag as any)?.startX) / props.dayWidth);

      // превью связи
      if (linkDrag) {
        setLinkDrag({ ...linkDrag, x, y: e.clientY - rect.top });
        return;
      }

      if (!drag) return;

      if (drag.kind === "create") {
        setTempCreate((cur) => (cur ? { ...cur, endX: x } : null));
        return;
      }

      const t = props.rows.find((r) => r.task.id === (drag as any).id)!.task;

      if (drag.kind === "move") {
        const dur = Math.ceil(
          diffDays((drag as any).origStart, (drag as any).origEnd) /
            (props.scale === "day" ? 1 : 7)
        );
        const ns = addDays(
          (drag as any).origStart,
          dx * (props.scale === "day" ? 1 : 7)
        );
        props.updateTask(t.id, {
          start: fmtDate(ns),
          end: fmtDate(addDays(ns, dur * (props.scale === "day" ? 1 : 7))),
          milestone: false,
        });
      }

      if (drag.kind === "resize-left") {
        const ns = addDays(
          (drag as any).origStart,
          dx * (props.scale === "day" ? 1 : 7)
        );
        if (ns <= parseDate(t.end))
          props.updateTask(t.id, { start: fmtDate(ns), milestone: false });
      }

      if (drag.kind === "resize-right") {
        const ne = addDays(
          (drag as any).origEnd,
          dx * (props.scale === "day" ? 1 : 7)
        );
        if (ne >= parseDate(t.start))
          props.updateTask(t.id, { end: fmtDate(ne), milestone: false });
      }
    };

    const onUp = (e: MouseEvent) => {
      // окончание линковки
      if (linkDrag) {
        const el = document.elementFromPoint(
          e.clientX,
          e.clientY
        ) as HTMLElement | null;
        const bar = el && (el.closest(".bar") as HTMLElement | null);
        const toId = bar?.dataset.id;
        if (toId && toId !== linkDrag.fromId)
          props.addLink(linkDrag.fromId, toId, props.depType, props.depLag);
        setLinkDrag(null);
      }

      // завершение создания бара
      if (drag?.kind === "create" && tempCreate) {
        if (!chartRef.current) return;
        const sx = Math.min(tempCreate.startX, tempCreate.endX);
        const ex = Math.max(tempCreate.startX, tempCreate.endX);
        const dateForX = (x: number) =>
          addDays(minDate, Math.floor(x / props.dayWidth) * unitDays);
        const s = fmtDate(dateForX(sx));
        const eDate = addDays(dateForX(ex), unitDays);
        const eiso = fmtDate(addDays(eDate, -1));
        const row = props.rows[drag.rowIndex];
        const parentId = row ? row.task.parentId ?? null : null;
        props.addTask({ start: s, end: eiso, title: "Новая задача" }, parentId);
      }

      setDrag(null);
      setTempCreate(null);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp, { once: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
    };
  }, [
    drag,
    linkDrag,
    props.depLag,
    props.depType,
    props.dayWidth,
    props.scale,
    props.rows,
    props.updateTask,
  ]);

  const totalHeight = props.rows.length * props.rowHeight;

  return (
    <div
      className="chart"
      ref={chartRef}
      onMouseDown={(e) => {
        // клик по пустому месту — начинаем «создание» новой задачи
        if ((e.target as HTMLElement).closest(".bar")) return;
        const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        const x =
          e.clientX - rect.left + (e.currentTarget as HTMLDivElement).scrollLeft;
        const y = e.clientY - rect.top;
        const rowIndex = Math.max(
          0,
          Math.min(
            props.rows.length - 1,
            Math.floor(y / props.rowHeight)
          )
        );
        setDrag({ kind: "create", startX: x, rowIndex });
        setTempCreate({ startX: x, endX: x, rowIndex });
      }}
    >
      <div style={{ width: chartWidth, height: totalHeight, position: "relative" }}>
        {/* Сетка и линии строк */}
        <svg width={chartWidth} height={totalHeight} style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: totalUnits }).map((_, i) => (
            <line
              key={i}
              x1={i * props.dayWidth + 0.5}
              y1={0}
              x2={i * props.dayWidth + 0.5}
              y2={totalHeight}
              stroke="#eef2f7"
            />
          ))}
          {props.rows.map((_, i) => (
            <line
              key={i}
              x1={0}
              x2={chartWidth}
              y1={i * props.rowHeight + 0.5}
              y2={i * props.rowHeight + 0.5}
              stroke="#e5e7eb"
            />
          ))}
        </svg>

        {/* Бары задач */}
        {props.rows.map(({ task, depth }, rowIndex) => {
          const span = props.derived.get(task.id)!;
          const s = parseDate(span.start);
          const e = parseDate(span.end);
          const durUnits = Math.max(
            1,
            Math.ceil((diffDays(s, e) + 1) / unitDays)
          );
          const x = xForDate(s);
          const w = Math.max(8, durUnits * props.dayWidth - 4);
          const top = rowIndex * props.rowHeight + 6;

          if (task.milestone) {
            const cx = xForDate(s) + props.dayWidth / 2;
            const cy = rowIndex * props.rowHeight + props.rowHeight / 2;
            const size = 8;
            return (
              <div
                key={task.id}
                className="bar milestone"
                data-id={task.id}
                style={{
                  left: cx - size,
                  top: cy - size,
                  width: size * 2,
                  height: size * 2,
                  position: "absolute",
                }}
                onMouseDown={(e) =>
                  setDrag({
                    kind: "move",
                    id: task.id,
                    startX: x,
                    origStart: s,
                    origEnd: e,
                  } as any)
                }
                onClick={() => props.setSelectedId(task.id)}
              >
                <svg width={size * 2} height={size * 2}>
                  <polygon
                    points={`${size},0 ${size * 2},${size} ${size},${size * 2} 0,${size}`}
                  />
                </svg>
                <div
                  className="link-h right"
                  title="Потянуть, чтобы связать"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (!chartRef.current) return;
                    const rect = chartRef.current.getBoundingClientRect();
                    setLinkDrag({
                      fromId: task.id,
                      x: e.clientX - rect.left + chartRef.current.scrollLeft,
                      y: e.clientY - rect.top,
                    });
                  }}
                />
              </div>
            );
          }

          const barClass = depth === 0 ? "bar-root" : "bar-sub";
          const progress = Math.max(0, Math.min(100, task.progress ?? 0));

          return (
            <div
              key={task.id}
              className={`bar ${barClass} ${
                props.selectedId === task.id ? "bar-selected" : ""
              }`}
              data-id={task.id}
              style={{
                left: x + 2,
                top,
                width: w,
                height: props.rowHeight - 12,
                position: "absolute",
              }}
              onMouseDown={(e) =>
                setDrag({
                  kind: "move",
                  id: task.id,
                  startX: x,
                  origStart: s,
                  origEnd: e,
                } as any)
              }
              onClick={() => props.setSelectedId(task.id)}
            >
              <div
                className="resize left"
                title="Растянуть влево (Alt+drag)"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({
                    kind: "resize-left",
                    id: task.id,
                    startX: x,
                    origStart: s,
                  });
                }}
              />
              <div
                className="resize right"
                title="Растянуть вправо (Shift+drag)"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({
                    kind: "resize-right",
                    id: task.id,
                    startX: x,
                    origEnd: e,
                  } as any);
                }}
              />
              <div className="bar-progress" style={{ width: `${progress}%` }} />
              <div className="bar-title">{task.title}</div>
              <div
                className="link-h right"
                title="Потянуть, чтобы связать"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (!chartRef.current) return;
                  const rect = chartRef.current.getBoundingClientRect();
                  setLinkDrag({
                    fromId: task.id,
                    x: e.clientX - rect.left + chartRef.current.scrollLeft,
                    y: e.clientY - rect.top,
                  });
                }}
              />
            </div>
          );
        })}

        {/* Временная «создаваемая» полоса */}
        {tempCreate && (
          <div
            className="creating"
            style={{
              left: Math.min(tempCreate.startX, tempCreate.endX),
              width: Math.abs(tempCreate.endX - tempCreate.startX),
              top: tempCreate.rowIndex * props.rowHeight + 6,
              height: props.rowHeight - 12,
            }}
          />
        )}
      </div>
    </div>
  );
}

export default GanttChart;