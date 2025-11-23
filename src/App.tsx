// src/App.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Task, Link } from "./types";
import {
  addDays,
  clamp,
  diffDays,
  fmtDate,
  parseDate,
  startOfMonth,
  startOfWeek,
  todayISO,
  uid,
} from "./utils";
import { toPlantUML } from "./plantuml";
import { Header } from "./components/Header";
import { LeftTable } from "./components/LeftTable";
import { GanttChart } from "./components/GanttChart";

// -------- Demo data (можно удалить) --------
const demoTasks: Task[] = [
  { id: "1", title: "Проект / Подготовка", start: todayISO, end: fmtDate(addDays(new Date(), 7)), parentId: null, collapsed: false, rollup: "auto", progress: 20 },
  { id: "2", title: "Исследование рынка", start: todayISO, end: fmtDate(addDays(new Date(), 3)), parentId: "1", rollup: "free", assignee: "Аня", progress: 50 },
  { id: "3", title: "ТЗ и дизайн", start: fmtDate(addDays(new Date(), 2)), end: fmtDate(addDays(new Date(), 7)), parentId: "1", deps: ["2"], rollup: "free", assignee: "Дима", progress: 15 },
  { id: "4", title: "Веха: утверждение", start: fmtDate(addDays(new Date(), 7)), end: fmtDate(addDays(new Date(), 7)), milestone: true, parentId: "1", deps: ["3"], rollup: "free" },
  { id: "5", title: "Разработка", start: fmtDate(addDays(new Date(), 4)), end: fmtDate(addDays(new Date(), 18)), parentId: null, rollup: "auto", progress: 0 },
  { id: "6", title: "Frontend", start: fmtDate(addDays(new Date(), 5)), end: fmtDate(addDays(new Date(), 14)), parentId: "5", rollup: "free", assignee: "Катя", progress: 0 },
  { id: "7", title: "Backend", start: fmtDate(addDays(new Date(), 5)), end: fmtDate(addDays(new Date(), 16)), parentId: "5", rollup: "free", assignee: "Олег", progress: 0 },
  { id: "8", title: "Релиз", start: fmtDate(addDays(new Date(), 20)), end: fmtDate(addDays(new Date(), 20)), milestone: true, parentId: null, deps: ["5"], rollup: "free" },
];

// -------- Local storage --------
const LS_KEY = "gantt-builder-state-v7";
function useLocalStorageTasks() {
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw) as Task[];
    } catch {}
    return demoTasks;
  });
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(tasks));
    } catch {}
  }, [tasks]);
  return { tasks, setTasks } as const;
}

// -------- Tree helpers (для WBS/сворачивания) --------
export function getChildren(tasks: Task[], id: string | null) {
  return tasks.filter((t) => (t.parentId ?? null) === id);
}
export function flattenTree(tasks: Task[]): { task: Task; depth: number; wbs: string }[] {
  const res: { task: Task; depth: number; wbs: string }[] = [];
  const walk = (id: string | null, depth: number, prefix: string) => {
    const kids = getChildren(tasks, id);
    kids.forEach((t, i) => {
      const wbs = prefix ? `${prefix}.${i + 1}` : `${i + 1}`;
      res.push({ task: t, depth, wbs });
      if (!t.collapsed) walk(t.id, depth + 1, wbs);
    });
  };
  walk(null, 0, "");
  return res;
}

// -------- Rollup дат родителя из детей --------
function buildDerivedDates(tasks: Task[]) {
  const byId = new Map(tasks.map((t) => [t.id, t] as const));
  const children = new Map<string | null, Task[]>();
  for (const t of tasks) {
    const key = t.parentId ?? null;
    if (!children.has(key)) children.set(key, []);
    children.get(key)!.push(t);
  }
  const memo = new Map<string, { start: string; end: string }>();
  const dfs = (id: string): { start: string; end: string } => {
    if (memo.has(id)) return memo.get(id)!;
    const t = byId.get(id)!;
    const kids = children.get(id) || [];
    let start = t.start;
    let end = t.end;
    if (t.rollup === "auto" && kids.length > 0) {
      let minS: Date | null = null;
      let maxE: Date | null = null;
      for (const k of kids) {
        const span = dfs(k.id);
        const s = parseDate(span.start);
        const e = parseDate(span.end);
        if (!minS || s < minS) minS = s;
        if (!maxE || e > maxE) maxE = e;
      }
      if (minS && maxE) {
        start = fmtDate(minS);
        end = fmtDate(maxE);
      }
    }
    const res = { start, end };
    memo.set(id, res);
    return res;
  };
  for (const t of tasks) dfs(t.id);
  return memo;
}

// -------- Автосдвиг FS --------
function autoScheduleFS(tasks: Task[], toId: string, fromId: string): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t] as const));
  const to = byId.get(toId);
  const from = byId.get(fromId);
  if (!to || !from) return tasks;
  const span = (t: Task) => ({ s: parseDate(t.start), e: parseDate(t.end) });
  const d = span(to);
  const fromSpan = span(from);
  const dur = Math.max(0, diffDays(d.s, d.e));
  const newStart = addDays(from.milestone ? fromSpan.e : fromSpan.e, 1);
  if (newStart > d.s) {
    const ns = fmtDate(newStart);
    const ne = fmtDate(addDays(newStart, dur));
    return tasks.map((t) => (t.id === to.id ? { ...t, start: ns, end: ne } : t));
  }
  return tasks;
}

// ===================== Main =====================
export default function App() {
  const { tasks, setTasks } = useLocalStorageTasks();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scale, setScale] = useState<"day" | "week">("day");
  const [dayWidth, setDayWidth] = useState(30);
  const [rowHeight, setRowHeight] = useState(36);
  const [depType, setDepType] = useState<Link["type"]>("FS");
  const [depLag, setDepLag] = useState(0);
  const [showExport, setShowExport] = useState(false);

  // derived
  const derived = useMemo(() => buildDerivedDates(tasks), [tasks]);
  const rows = useMemo(() => flattenTree(tasks), [tasks]);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t] as const)), [tasks]);
  const plantUml = useMemo(() => toPlantUML(tasks, derived), [tasks, derived]);

  // undo/redo
  const undo = useRef<Task[][]>([]);
  const redo = useRef<Task[][]>([]);
  const commit = (next: Task[]) => {
    undo.current.push(tasks);
    redo.current = [];
    setTasks(next);
  };
  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    redo.current.push(tasks);
    setTasks(prev);
  };
  const doRedo = () => {
    const nxt = redo.current.pop();
    if (!nxt) return;
    undo.current.push(tasks);
    setTasks(nxt);
  };

  // CRUD
  const addTask = (partial?: Partial<Task>, parentId: string | null = null) => {
    const id = uid();
    const start = partial?.start || todayISO;
    const end = partial?.end || fmtDate(addDays(parseDate(start), 3));
    const t: Task = {
      id,
      title: partial?.title || `Новая задача ${id}`,
      start,
      end,
      parentId,
      milestone: partial?.milestone || false,
      deps: partial?.deps || [],
      links: partial?.links || [],
      collapsed: false,
      rollup: partial?.rollup || "free",
      assignee: partial?.assignee || "",
      progress: partial?.progress ?? 0,
    };
    commit([...tasks, t]);
    setSelectedId(id);
  };
  const updateTask = (id: string, patch: Partial<Task>) =>
    commit(tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const deleteTask = (id: string) => {
    const ids = new Set<string>();
    const mark = (tid: string) => {
      ids.add(tid);
      tasks
        .filter((t) => t.parentId === tid)
        .forEach((ch) => mark(ch.id));
    };
    mark(id);
    commit(
      tasks
        .filter((t) => !ids.has(t.id))
        .map((t) => ({
          ...t,
          deps: (t.deps || []).filter((d) => !ids.has(d)),
          links: (t.links || []).filter((l) => !ids.has(l.fromId)),
        }))
    );
    if (selectedId && ids.has(selectedId)) setSelectedId(null);
  };
  const toggleCollapse = (id: string) =>
    updateTask(id, { collapsed: !byId.get(id)!.collapsed });

  // link helpers
  function addLink(fromId: string, toId: string, type: Link["type"], lag = 0) {
    const to = byId.get(toId);
    if (!to) return;
    const prev = to.links || [];
    if (prev.some((l) => l.fromId === fromId && l.type === type && (l.lag || 0) === (lag || 0)))
      return;
    updateTask(toId, { links: [...prev, { fromId, type, lag }] });
    if (type === "FS" && (!lag || lag === 0)) {
      const next = autoScheduleFS(tasks, toId, fromId);
      setTasks(next);
    }
  }

  // helpers for header
  const unitDays = scale === "day" ? 1 : 7;
  const minDate = useMemo(() => {
    if (tasks.length === 0) return parseDate(todayISO);
    const raw = tasks.reduce(
      (min, t) => {
        const s = parseDate(derived.get(t.id)!.start);
        return s < min ? s : min;
      },
      parseDate(derived.get(tasks[0].id)!.start)
    );
    return scale === "week" ? startOfWeek(raw) : startOfMonth(raw);
  }, [tasks, derived, scale]);
  const maxDate = useMemo(() => {
    if (tasks.length === 0) return parseDate(todayISO);
    return tasks.reduce(
      (max, t) => {
        const e = parseDate(derived.get(t.id)!.end);
        return e > max ? e : max;
      },
      parseDate(derived.get(tasks[0].id)!.end)
    );
  }, [tasks, derived]);

  const totalUnits = Math.max(
    30 / unitDays,
    Math.ceil((diffDays(minDate, addDays(maxDate, 5)) + 1) / unitDays)
  );

  const downloadPUML = () => {
    const blob = new Blob([plantUml], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gantt-${Date.now()}.puml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteTask(selectedId);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        doUndo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        doRedo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, tasks]);

  return (
    <div className="app">
      <Header
        scale={scale}
        setScale={setScale}
        dayWidth={dayWidth}
        setDayWidth={(f) => setDayWidth((d) => f(d))}
        fitToTasks={() => {
          const viewport = Math.max(800, window.innerWidth - 300);
          const target = Math.max(
            16,
            Math.min(120, Math.floor((viewport - 24) / totalUnits))
          );
          setDayWidth(target);
        }}
        rowHeight={rowHeight}
        setRowHeight={(f) => setRowHeight((h) => f(h))}
        depType={depType}
        setDepType={setDepType}
        depLag={depLag}
        setDepLag={setDepLag}
        onAddTask={() => addTask({})}
        onAddChild={() => selectedId && addTask({}, selectedId)}
        onExport={() => setShowExport(true)}
        onDownload={downloadPUML}
        onReset={() => setTasks(demoTasks)}
        onClear={() => {
          setTasks([]);
          setSelectedId(null);
        }}
      />

      {/* Заголовок таблицы */}
      <div
        className="grid"
        style={{
          gridTemplateColumns: `${56 + 260 + 120 + 120 + 90 + 140 + 90 + 40}px 1fr`,
        }}
      >
        <div className="grid-left header-cells">
          <div style={{ width: 56 }}>№</div>
          <div style={{ width: 260 }}>Задача</div>
          <div style={{ width: 120 }}>Начало</div>
          <div style={{ width: 120 }}>Конец</div>
          <div style={{ width: 90 }}>Длит.</div>
          <div style={{ width: 140 }}>Исполнитель</div>
          <div style={{ width: 90 }}>Прогресс</div>
        </div>
        <div className="grid-right" />
      </div>

      <div
        className="grid"
        style={{
          gridTemplateColumns: `${56 + 260 + 120 + 120 + 90 + 140 + 90 + 40}px 1fr`,
        }}
      >
        <LeftTable
          rows={rows}
          rowHeight={rowHeight}
          selectedId={selectedId}
          setSelectedId={(id) => setSelectedId(id)}
          getChildren={getChildren}
          tasks={tasks}
          updateTask={updateTask}
          addTask={addTask}
          deleteTask={deleteTask}
          toggleCollapse={toggleCollapse}
          parseDate={parseDate}
          diffDays={diffDays}
          fmtDate={fmtDate}
        />

        <GanttChart
          tasks={tasks}
          rows={rows}
          derived={derived}
          scale={scale}
          dayWidth={dayWidth}
          setDayWidth={(f) => setDayWidth((d) => f(d))}
          rowHeight={rowHeight}
          selectedId={selectedId}
          setSelectedId={(id) => setSelectedId(id)}
          updateTask={updateTask}
          addTask={addTask}
          depType={depType}
          depLag={depLag}
          addLink={addLink}
        />
      </div>

      {selectedId &&
        (() => {
          const t = byId.get(selectedId)!;
          const sd = parseDate(t.start);
          const ed = parseDate(t.end);
          const duration = t.milestone ? 0 : diffDays(sd, ed) + 1;
          return (
            <div className="task-info">
              <span className="ti-name">{t.title}</span>
              <span>
                Начало: <b>{t.start}</b>
              </span>
              <span>
                Конец: <b>{t.end}</b>
              </span>
              <span>
                Длит.: <b>{duration} дн</b>
              </span>
              <span>
                Исп.: <b>{t.assignee || "—"}</b>
              </span>
              <span>
                Прогресс: <b>{t.progress ?? 0}%</b>
              </span>
              {t.deps && t.deps.length > 0 && <span>deps(FS): {t.deps.length}</span>}
              {t.links && t.links.length > 0 && (
                <span>
                  links:{" "}
                  {t.links
                    .map((l) => `${l.type}:${byId.get(l.fromId)?.title || l.fromId}`)
                    .join(", ")}
                </span>
              )}
            </div>
          );
        })()}

      {showExport && (
        <div className="modal" onClick={() => setShowExport(false)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <div className="modal-h">
              <div className="title">PlantUML экспорт</div>
              <button className="icon" onClick={() => setShowExport(false)}>
                ✕
              </button>
            </div>
            <textarea className="code" value={plantUml} readOnly />
            <div className="modal-actions">
              <button
                className="btn"
                onClick={() => navigator.clipboard.writeText(plantUml)}
              >
                Копировать
              </button>
              <button className="btn" onClick={downloadPUML}>
                Скачать .puml
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}