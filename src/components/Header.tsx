// src/components/Header.tsx
import React from "react";
import { Link } from "../types";
import { clamp } from "../utils";

type HeaderProps = {
  scale: "day" | "week";
  setScale: (s: "day" | "week") => void;
  dayWidth: number;
  setDayWidth: (f: (d: number) => number) => void;
  fitToTasks: () => void;
  rowHeight: number;
  setRowHeight: (f: (h: number) => number) => void;
  depType: Link["type"];
  setDepType: (t: Link["type"]) => void;
  depLag: number;
  setDepLag: (n: number) => void;
  onAddTask: () => void;
  onAddChild: () => void;
  onExport: () => void;
  onDownload: () => void;
  onReset: () => void;
  onClear: () => void;
};

export const Header: React.FC<HeaderProps> = (props) => {
  return (
    <div className="topbar">
      <div className="title">Online Gantt — Lite</div>
      <div className="grow" />
      <button className="btn" onClick={props.onAddTask}>Задача</button>
      <button className="btn" onClick={props.onAddChild}>Подзадача</button>
      <span className="sep" />
      <button
        className="btn"
        onClick={() => props.setScale(props.scale === "day" ? "week" : "day")}
      >
        {props.scale === "day" ? "Недели" : "Дни"}
      </button>
      <button
        className="btn"
        onClick={() => props.setDayWidth((d) => clamp(d + 6, 16, 120))}
      >
        Зум +
      </button>
      <button
        className="btn"
        onClick={() => props.setDayWidth((d) => clamp(d - 6, 16, 120))}
      >
        Зум −
      </button>
      <button className="btn" onClick={props.fitToTasks}>Подогнать</button>
      <button
        className="btn"
        onClick={() => props.setRowHeight((h) => clamp(h + 4, 24, 64))}
      >
        Высота +
      </button>
      <button
        className="btn"
        onClick={() => props.setRowHeight((h) => clamp(h - 4, 24, 64))}
      >
        Высота −
      </button>
      <span className="sep" />
      <label className="lbl">
        Связь
        <select
          value={props.depType}
          onChange={(e) => props.setDepType(e.target.value as Link["type"])}
        >
          <option value="FS">FS</option>
          <option value="SS">SS</option>
          <option value="FF">FF</option>
          <option value="SF">SF</option>
        </select>
      </label>
      <label className="lbl">
        Лаг
        <input
          type="number"
          style={{ width: 60 }}
          value={props.depLag}
          onChange={(e) => props.setDepLag(parseInt(e.target.value || "0", 10))}
        />
        дн
      </label>
      <span className="sep" />
      <button className="btn" onClick={props.onExport}>Экспорт PlantUML</button>
      <button className="btn" onClick={props.onDownload}>Скачать .puml</button>
      <span className="sep" />
      <button className="btn" onClick={props.onReset}>Демо</button>
      <button className="btn btn-danger" onClick={props.onClear}>Очистить</button>
    </div>
  );
};