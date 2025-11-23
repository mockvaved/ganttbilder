// Связь между задачами
export type Link = {
  fromId: string;
  type: "FS" | "SS" | "FF" | "SF";
  lag?: number; // опционально: задержка в днях
};

// Основная структура задачи
export type Task = {
  id: string;
  title: string;
  start: string; // ISO-строка даты YYYY-MM-DD
  end: string;   // ISO-строка даты YYYY-MM-DD
  parentId?: string | null;
  milestone?: boolean;     // если true, то end === start
  collapsed?: boolean;     // свёрнута ли ветка
  deps?: string[];         // для обратной совместимости: простые FS-зависимости
  links?: Link[];          // новые зависимости с типами
  rollup?: "free" | "auto"; // auto = даты родителя берутся по span детей
  assignee?: string;       // исполнитель
  progress?: number;       // прогресс 0–100
};