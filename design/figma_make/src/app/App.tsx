import { useState, useEffect, useRef } from "react";
import {
  AlertCircle, AlertTriangle, BarChart2, Bell, Check, CheckCircle2,
  ChevronDown, ChevronRight, Circle, Clock, Edit2, Eye, FileText,
  Filter, Folder, FolderOpen, Hash, Image, Inbox, Info, Kanban,
  LayoutList, Link2, LogOut, MoreHorizontal, Paperclip, Plus, Search,
  Settings, Shield, Tag, Trash2, User, UserCheck, Users, X, Zap,
  ArrowLeft, RefreshCw, Calendar, Copy, ExternalLink, Activity,
} from "lucide-react";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { api } from "./api";

// Demo mode (GitHub Pages): no backend — data lives in the browser using the
// seed arrays below. Enabled at build time with VITE_DEMO=1.
const DEMO = (import.meta as any).env?.VITE_DEMO === "1";

// ─── Types ─────────────────────────────────────────────────────────────────
type Status = "new" | "in_progress" | "review" | "resolved" | "closed";
type Priority = "critical" | "high" | "medium" | "low";
type View = "issues" | "my_issues" | "kanban" | "analytics" | "admin" | "tags" | "profile" | "notifications" | "audit";

interface Issue {
  id: string; title: string; status: Status; priority: Priority;
  catalogId: string; assigneeId: number | null; authorId: number;
  tagIds: string[]; createdAt: string; description: string; comments: IComment[];
}
interface IComment { id: number; userId: number; text: string; createdAt: string; }
interface CatalogNode { id: string; name: string; parentId: string | null; }
interface AppUser { id: number; name: string; initials: string; role: "operator" | "engineer" | "admin"; email: string; color: string; active: boolean; }
interface AppTag { id: string; name: string; bg: string; text: string; }

// ─── Config ────────────────────────────────────────────────────────────────
const STATUS_CFG: Record<Status, { label: string; color: string; dot: string }> = {
  new:         { label: "Новая",       color: "#3b82f6", dot: "#3b82f6" },
  in_progress: { label: "В работе",   color: "#f5a623", dot: "#f5a623" },
  review:      { label: "На проверке", color: "#8b5cf6", dot: "#8b5cf6" },
  resolved:    { label: "Решена",      color: "#30a46c", dot: "#30a46c" },
  closed:      { label: "Закрыта",     color: "#9b9a97", dot: "#9b9a97" },
};
const PRIORITY_CFG: Record<Priority, { label: string; color: string }> = {
  critical: { label: "Критический", color: "#e5484d" },
  high:     { label: "Высокий",     color: "#f76808" },
  medium:   { label: "Средний",     color: "#f5a623" },
  low:      { label: "Низкий",      color: "#8b8b8b" },
};

// ─── Mock data ─────────────────────────────────────────────────────────────
// Populated from the backend on login (see bootstrap in App).
let CURRENT_USER: AppUser | null = null;
let USERS: AppUser[] = [
  { id: 1, name: "Алексей Иванов",    initials: "АИ", role: "admin",    email: "a.ivanov@factory.ru",    color: "#818cf8", active: true  },
  { id: 2, name: "Мария Смирнова",    initials: "МС", role: "engineer", email: "m.smirnova@factory.ru",  color: "#34d399", active: true  },
  { id: 3, name: "Дмитрий Козлов",   initials: "ДК", role: "operator", email: "d.kozlov@factory.ru",    color: "#f59e0b", active: true  },
  { id: 4, name: "Елена Попова",      initials: "ЕП", role: "engineer", email: "e.popova@factory.ru",    color: "#60a5fa", active: true  },
  { id: 5, name: "Николай Волков",   initials: "НВ", role: "operator", email: "n.volkov@factory.ru",    color: "#f472b6", active: false },
];

let CATALOGS: CatalogNode[] = [
  { id: "c1", name: "Цех №1",            parentId: null },
  { id: "c2", name: "Цех №2",            parentId: null },
  { id: "c3", name: "Линия сборки А",    parentId: "c1" },
  { id: "c4", name: "Линия сборки Б",    parentId: "c1" },
  { id: "c5", name: "Линия сборки В",    parentId: "c2" },
  { id: "c6", name: "Станция контроля",  parentId: "c3" },
  { id: "c7", name: "Склад",             parentId: null },
];

let TAGS: AppTag[] = [
  { id: "t1", name: "Сварка",      bg: "#dbeafe", text: "#1d4ed8" },
  { id: "t2", name: "Электрика",   bg: "#fef3c7", text: "#92400e" },
  { id: "t3", name: "Механика",    bg: "#d1fae5", text: "#065f46" },
  { id: "t4", name: "ПО",          bg: "#ede9fe", text: "#5b21b6" },
  { id: "t5", name: "Безопасность",bg: "#fee2e2", text: "#991b1b" },
  { id: "t6", name: "Гидравлика",  bg: "#fce7f3", text: "#9d174d" },
];

const INIT_ISSUES: Issue[] = [
  { id: "ERR-1042", title: "Перегрев двигателя на участке 3А", status: "in_progress", priority: "critical", catalogId: "c3", assigneeId: 2, authorId: 3, tagIds: ["t1", "t3"], createdAt: "2024-06-18", description: "Зафиксирован перегрев привода конвейера. Температура превышает норму на 18°C. Требуется замена охлаждающей жидкости и проверка термостата.", comments: [{ id: 1, userId: 2, text: "Взяла в работу, вызвала механика.", createdAt: "2024-06-18 14:02" }, { id: 2, userId: 3, text: "Обнаружил утечку в патрубке.", createdAt: "2024-06-18 15:30" }] },
  { id: "ERR-1041", title: "Сбой датчика давления на гидравлике", status: "new", priority: "high", catalogId: "c4", assigneeId: null, authorId: 3, tagIds: ["t6"], createdAt: "2024-06-17", description: "Датчик P-204 показывает нулевое давление при нормальной работе системы. Возможна неисправность самого датчика или кабеля.", comments: [] },
  { id: "ERR-1040", title: "Смещение подшипника ротора",          status: "review",      priority: "high",     catalogId: "c3", assigneeId: 4, authorId: 2, tagIds: ["t3"],       createdAt: "2024-06-16", description: "Выявлено смещение подшипника ротора двигателя М-7 на 2.3 мм. Вибрация превышает допустимые значения.", comments: [{ id: 3, userId: 4, text: "Провела замеры, подтверждаю дефект.", createdAt: "2024-06-17 09:15" }] },
  { id: "ERR-1039", title: "Ошибка ПЛК — цикл остановки линии",  status: "resolved",    priority: "critical", catalogId: "c5", assigneeId: 2, authorId: 1, tagIds: ["t4"],       createdAt: "2024-06-15", description: "ПЛК Siemens S7-300 генерирует код ошибки 0x8001. Линия останавливается каждые ~40 минут.", comments: [{ id: 4, userId: 2, text: "Обновила прошивку. Ошибка не повторяется 24 ч.", createdAt: "2024-06-16 11:00" }] },
  { id: "ERR-1038", title: "Трещина на сварном шве секции B7",    status: "new",         priority: "critical", catalogId: "c6", assigneeId: 3, authorId: 3, tagIds: ["t1", "t5"], createdAt: "2024-06-14", description: "При визуальном осмотре обнаружена трещина длиной 12 мм на сварном шве рамы конвейера.", comments: [] },
  { id: "ERR-1037", title: "Износ зубчатой передачи редуктора",   status: "in_progress", priority: "medium",   catalogId: "c4", assigneeId: 4, authorId: 2, tagIds: ["t3"],       createdAt: "2024-06-13", description: "Повышенный шум и вибрация редуктора R-12. Рекомендуется замена шестерни при ближайшем ТО.", comments: [] },
  { id: "ERR-1036", title: "Короткое замыкание щита 4Б",          status: "closed",      priority: "high",     catalogId: "c1", assigneeId: 1, authorId: 3, tagIds: ["t2", "t5"], createdAt: "2024-06-10", description: "Произошло кз в распределительном щите. Автомат сработал. Причина — окисление контактов.", comments: [{ id: 5, userId: 1, text: "Заменены контакты. Проверена изоляция. Инцидент закрыт.", createdAt: "2024-06-12 16:45" }] },
  { id: "ERR-1035", title: "Некалиброванный манометр линии сжатого воздуха", status: "resolved", priority: "low", catalogId: "c7", assigneeId: 5, authorId: 3, tagIds: ["t6"], createdAt: "2024-06-08", description: "Манометр в зоне хранения показывает +0.4 бар избытка. Заменён на поверенный прибор.", comments: [] },
  { id: "ERR-1034", title: "Смещение конвейерной ленты вправо",   status: "in_progress", priority: "medium",   catalogId: "c3", assigneeId: 2, authorId: 2, tagIds: ["t3"],       createdAt: "2024-06-07", description: "Лента смещается на 15–20 мм вправо при полной нагрузке. Регулировка натяжения не помогает.", comments: [] },
  { id: "ERR-1033", title: "Некорректная маркировка деталей партии 440", status: "closed", priority: "low", catalogId: "c7", assigneeId: 1, authorId: 3, tagIds: [], createdAt: "2024-06-05", description: "Партия 440 промаркирована кодом предыдущей партии. Решено перемаркировать вручную.", comments: [] },
];

const NOTIFS = [
  { id: 1, read: false, text: "Вам назначена проблема ERR-1041", time: "10 мин назад", icon: "assign" },
  { id: 2, read: false, text: "Статус ERR-1040 изменён на «На проверке»", time: "1 ч назад", icon: "status" },
  { id: 3, read: false, text: "Новый комментарий в ERR-1042 от Дмитрия Козлова", time: "2 ч назад", icon: "comment" },
  { id: 4, read: true,  text: "ERR-1039 отмечена как решённая", time: "вчера", icon: "resolve" },
  { id: 5, read: true,  text: "Вам назначена проблема ERR-1037", time: "2 дня назад", icon: "assign" },
];

let AUDIT_LOG = [
  { id: 1, userId: 2, action: "Статус изменён",     resource: "ERR-1042", detail: "in_progress",  time: "18.06.2024 14:02" },
  { id: 2, userId: 3, action: "Создана проблема",   resource: "ERR-1041", detail: "",              time: "17.06.2024 11:45" },
  { id: 3, userId: 4, action: "Добавлен комментарий", resource: "ERR-1040", detail: "3 слова",    time: "17.06.2024 09:15" },
  { id: 4, userId: 2, action: "Статус изменён",     resource: "ERR-1039", detail: "resolved",      time: "16.06.2024 11:00" },
  { id: 5, userId: 1, action: "Назначен ответственный", resource: "ERR-1039", detail: "Мария С.", time: "15.06.2024 09:30" },
  { id: 6, userId: 3, action: "Создана проблема",   resource: "ERR-1038", detail: "",              time: "14.06.2024 16:20" },
  { id: 7, userId: 1, action: "Статус изменён",     resource: "ERR-1036", detail: "closed",        time: "12.06.2024 16:45" },
  { id: 8, userId: 3, action: "Создана проблема",   resource: "ERR-1036", detail: "",              time: "10.06.2024 08:00" },
];

const ANALYTICS_TIME = [
  { month: "Янв", created: 12, resolved: 8  },
  { month: "Фев", created: 18, resolved: 14 },
  { month: "Мар", created: 9,  resolved: 11 },
  { month: "Апр", created: 22, resolved: 19 },
  { month: "Май", created: 15, resolved: 13 },
  { month: "Июн", created: 10, resolved: 6  },
];
const PIE_DATA = [
  { name: "Новые",       value: 3,  color: "#3b82f6" },
  { name: "В работе",   value: 3,  color: "#f5a623" },
  { name: "На проверке",value: 1,  color: "#8b5cf6" },
  { name: "Решены",     value: 2,  color: "#30a46c" },
  { name: "Закрыты",    value: 1,  color: "#9b9a97" },
];
const CATALOG_BAR = [
  { name: "Линия А", value: 4 },
  { name: "Линия Б", value: 2 },
  { name: "Линия В", value: 2 },
  { name: "Склад",   value: 1 },
  { name: "Цех №1",  value: 1 },
];

// ─── Small components ──────────────────────────────────────────────────────
function Avatar({ user, size = "sm" }: { user: AppUser; size?: "sm" | "md" | "lg" }) {
  const sz = size === "lg" ? "w-12 h-12 text-base" : size === "md" ? "w-8 h-8 text-sm" : "w-6 h-6 text-[11px]";
  return (
    <div className={`${sz} rounded-full flex items-center justify-center font-medium shrink-0 select-none`} style={{ background: user.color + "33", color: user.color }}>
      {user.initials}
    </div>
  );
}

function StatusBadge({ status, onClick }: { status: Status; onClick?: () => void }) {
  const cfg = STATUS_CFG[status];
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[12px] font-medium transition-colors hover:opacity-80" style={{ background: cfg.color + "15", color: cfg.color }}>
      <div className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.color }} />
      {cfg.label}
    </button>
  );
}

function PriorityBadge({ priority }: { priority: Priority }) {
  const cfg = PRIORITY_CFG[priority];
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-medium" style={{ color: cfg.color }}>
      <AlertCircle size={12} />
      {cfg.label}
    </span>
  );
}

function TagChip({ tag }: { tag: AppTag }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium" style={{ background: tag.bg, color: tag.text }}>
      {tag.name}
    </span>
  );
}

function IssueId({ id }: { id: string }) {
  return <span className="font-mono text-[12px] text-[#787774]">{id}</span>;
}

// ─── Sidebar ───────────────────────────────────────────────────────────────
function Sidebar({
  view, setView, selectedCatalog, setSelectedCatalog, onCreateIssue,
}: {
  view: View; setView: (v: View) => void;
  selectedCatalog: string | null; setSelectedCatalog: (id: string | null) => void;
  onCreateIssue: () => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["c1", "c2"]));
  const toggle = (id: string) => setExpanded(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const roots = CATALOGS.filter(c => !c.parentId);

  function CatalogItem({ node, depth = 0 }: { node: CatalogNode; depth?: number }) {
    const children = CATALOGS.filter(c => c.parentId === node.id);
    const isOpen = expanded.has(node.id);
    const isActive = selectedCatalog === node.id;
    return (
      <div>
        <div
          className={`group flex items-center gap-1 py-[5px] pr-2 rounded-md cursor-pointer select-none transition-colors ${isActive ? "bg-accent" : "hover:bg-accent"}`}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          onClick={() => { setSelectedCatalog(node.id); setView("issues"); }}
        >
          {children.length > 0 ? (
            <button onClick={e => { e.stopPropagation(); toggle(node.id); }} className="p-0.5 rounded hover:bg-black/5">
              {isOpen ? <ChevronDown size={12} className="text-[#787774]" /> : <ChevronRight size={12} className="text-[#787774]" />}
            </button>
          ) : <span className="w-4" />}
          {isOpen && children.length > 0 ? <FolderOpen size={14} className="text-[#787774] shrink-0" /> : <Folder size={14} className="text-[#787774] shrink-0" />}
          <span className={`text-[13px] flex-1 truncate ${isActive ? "font-medium text-[#1a1a1a]" : "text-[#1a1a1a]"}`}>{node.name}</span>
          <button className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-black/10 text-[#787774]" onClick={e => e.stopPropagation()}>
            <MoreHorizontal size={12} />
          </button>
        </div>
        {isOpen && children.map(ch => <CatalogItem key={ch.id} node={ch} depth={depth + 1} />)}
      </div>
    );
  }

  const navItems: { id: View; icon: typeof LayoutList; label: string }[] = [
    { id: "issues",    icon: LayoutList, label: "Все проблемы" },
    { id: "my_issues", icon: User,       label: "Мои задачи" },
    { id: "kanban",    icon: Kanban,     label: "Канбан" },
    { id: "analytics", icon: BarChart2,  label: "Аналитика" },
  ];

  return (
    <aside className="w-64 shrink-0 flex flex-col border-r border-border bg-secondary overflow-hidden">
      {/* Workspace header */}
      <div className="px-3 py-3 border-b border-border">
        <div className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent cursor-pointer">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center">
            <Zap size={12} className="text-white" />
          </div>
          <span className="text-[13px] font-semibold text-[#1a1a1a] flex-1">ТехКонтроль</span>
          <ChevronDown size={13} className="text-[#787774]" />
        </div>
      </div>

      {/* Nav */}
      <div className="px-2 pt-2 pb-1">
        {navItems.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => { setView(id); if (id !== "issues" && id !== "my_issues") setSelectedCatalog(null); }}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[13px] transition-colors ${view === id ? "bg-accent font-medium text-[#1a1a1a]" : "text-[#787774] hover:bg-accent hover:text-[#1a1a1a]"}`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      <div className="px-4 py-1.5 text-[11px] font-semibold text-[#9b9a97] uppercase tracking-wider mt-1">Каталоги</div>

      {/* Catalog tree */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {roots.map(node => <CatalogItem key={node.id} node={node} />)}
      </div>

      {/* Create button */}
      <div className="px-3 py-3 border-t border-border">
        <button
          onClick={onCreateIssue}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-primary text-white text-[13px] font-medium rounded-lg hover:bg-indigo-600 transition-colors"
        >
          <Plus size={14} /> Создать проблему
        </button>
      </div>
    </aside>
  );
}

// ─── Topbar ────────────────────────────────────────────────────────────────
function Topbar({
  breadcrumbs, view, setView, onSearch, unread,
}: {
  breadcrumbs: string[]; view: View; setView: (v: View) => void; onSearch: () => void; unread: number;
}) {
  return (
    <header className="h-12 border-b border-border flex items-center px-4 gap-4 shrink-0 bg-white">
      <div className="flex items-center gap-1 text-[13px] text-[#787774] min-w-0 flex-1">
        {breadcrumbs.map((crumb, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={12} className="shrink-0" />}
            <span className={i === breadcrumbs.length - 1 ? "text-[#1a1a1a] font-medium" : ""}>{crumb}</span>
          </span>
        ))}
      </div>

      {/* Search */}
      <button
        onClick={onSearch}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary text-[#787774] text-[13px] hover:bg-accent transition-colors w-56"
      >
        <Search size={13} />
        <span className="flex-1 text-left">Поиск…</span>
        <kbd className="text-[10px] bg-white border border-border rounded px-1">⌘K</kbd>
      </button>

      <div className="flex items-center gap-1">
        <button
          onClick={() => setView("notifications")}
          className="relative p-2 rounded-lg hover:bg-accent transition-colors text-[#787774]"
        >
          <Bell size={16} />
          {unread > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 bg-primary text-white text-[9px] font-bold rounded-full flex items-center justify-center">{unread}</span>
          )}
        </button>
        <button onClick={() => setView("profile")} className="ml-1">
          {CURRENT_USER && <Avatar user={CURRENT_USER} size="sm" />}
        </button>
      </div>
    </header>
  );
}

// ─── Issue list ────────────────────────────────────────────────────────────
function IssueList({
  issues, onSelectIssue, myOnly,
}: {
  issues: Issue[]; onSelectIssue: (id: string) => void; myOnly?: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");
  const filtered = issues.filter(i => {
    if (myOnly && i.assigneeId !== (CURRENT_USER?.id ?? -1)) return false;
    if (statusFilter !== "all" && i.status !== statusFilter) return false;
    if (priorityFilter !== "all" && i.priority !== priorityFilter) return false;
    return true;
  });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Metrics strip */}
      <div className="px-6 py-3 border-b border-border flex items-center gap-6 text-[13px] text-[#787774] shrink-0">
        <span>Всего: <strong className="text-[#1a1a1a]">{issues.length}</strong></span>
        <span>Открыто: <strong className="text-[#1a1a1a]">{issues.filter(i => i.status === "new" || i.status === "in_progress").length}</strong></span>
        <span>Критичных: <strong className="text-red-500">{issues.filter(i => i.priority === "critical").length}</strong></span>
        <span>Решено: <strong className="text-green-600">{issues.filter(i => i.status === "resolved").length}</strong></span>
      </div>

      {/* Filter bar */}
      <div className="px-6 py-2.5 border-b border-border flex items-center gap-3 shrink-0">
        <Filter size={13} className="text-[#787774]" />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as Status | "all")}
          className="text-[12px] bg-secondary border border-border rounded-lg px-2 py-1 outline-none text-[#1a1a1a]"
        >
          <option value="all">Все статусы</option>
          {(Object.keys(STATUS_CFG) as Status[]).map(s => <option key={s} value={s}>{STATUS_CFG[s].label}</option>)}
        </select>
        <select
          value={priorityFilter}
          onChange={e => setPriorityFilter(e.target.value as Priority | "all")}
          className="text-[12px] bg-secondary border border-border rounded-lg px-2 py-1 outline-none text-[#1a1a1a]"
        >
          <option value="all">Все приоритеты</option>
          {(Object.keys(PRIORITY_CFG) as Priority[]).map(p => <option key={p} value={p}>{PRIORITY_CFG[p].label}</option>)}
        </select>
        <span className="ml-auto text-[12px] text-[#9b9a97]">{filtered.length} из {issues.length}</span>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#9b9a97]">
          <AlertCircle size={40} strokeWidth={1} />
          <p className="text-[14px] font-medium">Здесь пока нет проблем</p>
          <p className="text-[13px]">Измените фильтры или создайте первую</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-white z-10">
              <tr className="border-b border-border">
                {["ID", "Название", "Статус", "Приоритет", "Теги", "Ответственный", "Дата"].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-medium text-[#787774] text-[12px] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(issue => {
                const assignee = USERS.find(u => u.id === issue.assigneeId);
                const cat = CATALOGS.find(c => c.id === issue.catalogId);
                return (
                  <tr
                    key={issue.id}
                    onClick={() => onSelectIssue(issue.id)}
                    className="border-b border-border hover:bg-secondary cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 whitespace-nowrap"><IssueId id={issue.id} /></td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className="text-[#1a1a1a] font-medium line-clamp-1">{issue.title}</span>
                      {cat && <div className="text-[11px] text-[#9b9a97] mt-0.5">{cat.name}</div>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={issue.status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><PriorityBadge priority={issue.priority} /></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {issue.tagIds.map(tid => { const t = TAGS.find(t => t.id === tid); return t ? <TagChip key={tid} tag={t} /> : null; })}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {assignee ? <div className="flex items-center gap-2"><Avatar user={assignee} /><span className="text-[12px] text-[#787774] whitespace-nowrap">{assignee.name.split(" ")[0]}</span></div> : <span className="text-[12px] text-[#9b9a97]">—</span>}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#787774] whitespace-nowrap">{issue.createdAt}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Issue panel ───────────────────────────────────────────────────────────
function IssuePanel({
  issue, onClose, onStatusChange, onAddComment,
}: {
  issue: Issue; onClose: () => void; onStatusChange: (id: string, s: Status) => void;
  onAddComment: (issueId: string, text: string) => void;
}) {
  const [comment, setComment] = useState("");
  const sendComment = () => { const t = comment.trim(); if (!t) return; onAddComment(issue.id, t); setComment(""); };
  const assignee = USERS.find(u => u.id === issue.assigneeId);
  const author = USERS.find(u => u.id === issue.authorId);
  const cat = CATALOGS.find(c => c.id === issue.catalogId);

  return (
    <div className="w-[480px] shrink-0 border-l border-border flex flex-col bg-white overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border flex items-start gap-3 shrink-0">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <IssueId id={issue.id} />
            <StatusBadge status={issue.status} onClick={() => {
              const statuses: Status[] = ["new","in_progress","review","resolved","closed"];
              const next = statuses[(statuses.indexOf(issue.status) + 1) % statuses.length];
              onStatusChange(issue.id, next);
            }} />
          </div>
          <h2 className="text-[16px] font-semibold text-[#1a1a1a] leading-snug">{issue.title}</h2>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary text-[#787774] shrink-0"><X size={16} /></button>
      </div>

      {/* Meta */}
      <div className="px-5 py-3 border-b border-border grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px] shrink-0">
        {[
          ["Приоритет", <PriorityBadge priority={issue.priority} />],
          ["Каталог",   <span className="text-[#1a1a1a]">{cat?.name ?? "—"}</span>],
          ["Ответственный", assignee ? <div className="flex items-center gap-1.5"><Avatar user={assignee} /><span className="text-[#1a1a1a]">{assignee.name}</span></div> : <span className="text-[#9b9a97]">Не назначен</span>],
          ["Автор",     author ? <div className="flex items-center gap-1.5"><Avatar user={author} /><span className="text-[#1a1a1a]">{author.name}</span></div> : null],
          ["Создана",   <span className="text-[#1a1a1a]">{issue.createdAt}</span>],
          ["Теги",      <div className="flex flex-wrap gap-1">{issue.tagIds.length ? issue.tagIds.map(tid => { const t = TAGS.find(t => t.id === tid); return t ? <TagChip key={tid} tag={t} /> : null; }) : <span className="text-[#9b9a97]">—</span>}</div>],
        ].map(([label, content], i) => (
          <div key={i}>
            <div className="text-[11px] text-[#9b9a97] mb-0.5">{label as string}</div>
            <div>{content as React.ReactNode}</div>
          </div>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <h4 className="text-[12px] font-semibold text-[#787774] uppercase tracking-wider mb-2">Описание</h4>
        <p className="text-[13px] text-[#1a1a1a] leading-relaxed mb-4">{issue.description}</p>

        {/* Photos placeholder */}
        <div className="border-2 border-dashed border-border rounded-xl p-4 text-center text-[#9b9a97] text-[12px] mb-4 hover:border-primary/40 transition-colors cursor-pointer">
          <Image size={20} className="mx-auto mb-1 text-[#d1d1cf]" />
          Перетащите фото или <span className="text-primary">выберите файл</span>
        </div>

        {/* Activity */}
        <h4 className="text-[12px] font-semibold text-[#787774] uppercase tracking-wider mb-3">Активность</h4>
        <div className="space-y-3 mb-4">
          {issue.comments.map(c => {
            const u = USERS.find(u => u.id === c.userId);
            return (
              <div key={c.id} className="flex gap-2.5">
                {u && <Avatar user={u} />}
                <div className="flex-1">
                  <div className="flex items-baseline gap-2 mb-0.5">
                    <span className="text-[12px] font-medium text-[#1a1a1a]">{u?.name}</span>
                    <span className="text-[11px] text-[#9b9a97]">{c.createdAt}</span>
                  </div>
                  <p className="text-[13px] text-[#1a1a1a] bg-secondary rounded-lg px-3 py-2">{c.text}</p>
                </div>
              </div>
            );
          })}
          {issue.comments.length === 0 && <p className="text-[12px] text-[#9b9a97]">Комментариев пока нет</p>}
        </div>
      </div>

      {/* Comment input */}
      <div className="px-5 py-3 border-t border-border shrink-0">
        <div className="flex gap-2">
          {CURRENT_USER && <Avatar user={CURRENT_USER} />}
          <div className="flex-1 flex items-center gap-2 bg-secondary rounded-lg px-3 py-2 border border-border focus-within:border-primary/50 transition-colors">
            <input
              value={comment}
              onChange={e => setComment(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") sendComment(); }}
              placeholder="Добавить комментарий… @упомяните кого-то"
              className="flex-1 bg-transparent text-[13px] outline-none text-[#1a1a1a] placeholder-[#9b9a97]"
            />
            {comment && <button onClick={sendComment} className="text-primary text-[12px] font-medium shrink-0">Отправить</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Create modal ──────────────────────────────────────────────────────────
function CreateModal({ onClose, onCreate }: { onClose: () => void; onCreate: (data: any) => void }) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [catalogId, setCatalogId] = useState("c1");
  const [priority, setPriority] = useState<Priority>("medium");
  const [assigneeId, setAssigneeId] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const handleCreate = () => {
    if (!title.trim()) return;
    onCreate({
      title: title.trim(), description: desc, catalogId, priority,
      assigneeId, tagIds: selectedTags,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-[520px] max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Новая проблема</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary text-[#787774]"><X size={16} /></button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
          <div>
            <input
              autoFocus value={title} onChange={e => setTitle(e.target.value)}
              placeholder="Название проблемы *"
              className="w-full text-[15px] font-medium text-[#1a1a1a] placeholder-[#9b9a97] outline-none border-b border-border pb-2 focus:border-primary/50 transition-colors"
            />
          </div>
          <div>
            <textarea
              value={desc} onChange={e => setDesc(e.target.value)}
              placeholder="Описание дефекта, условия возникновения…"
              rows={3}
              className="w-full text-[13px] text-[#1a1a1a] placeholder-[#9b9a97] outline-none resize-none bg-secondary rounded-lg px-3 py-2 border border-border focus:border-primary/50 transition-colors"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[12px] text-[#787774] font-medium block mb-1">Каталог</label>
              <select value={catalogId} onChange={e => setCatalogId(e.target.value)} className="w-full text-[13px] bg-secondary border border-border rounded-lg px-2 py-2 outline-none">
                {CATALOGS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[12px] text-[#787774] font-medium block mb-1">Приоритет</label>
              <select value={priority} onChange={e => setPriority(e.target.value as Priority)} className="w-full text-[13px] bg-secondary border border-border rounded-lg px-2 py-2 outline-none">
                {(Object.keys(PRIORITY_CFG) as Priority[]).map(p => <option key={p} value={p}>{PRIORITY_CFG[p].label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-[12px] text-[#787774] font-medium block mb-1">Ответственный</label>
            <select value={assigneeId ?? ""} onChange={e => setAssigneeId(e.target.value ? Number(e.target.value) : null)} className="w-full text-[13px] bg-secondary border border-border rounded-lg px-2 py-2 outline-none">
              <option value="">Не назначен</option>
              {USERS.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[12px] text-[#787774] font-medium block mb-1.5">Теги</label>
            <div className="flex flex-wrap gap-1.5">
              {TAGS.map(tag => {
                const active = selectedTags.includes(tag.id);
                return (
                  <button key={tag.id} onClick={() => setSelectedTags(prev => active ? prev.filter(t => t !== tag.id) : [...prev, tag.id])}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-all ${active ? "opacity-100 ring-2 ring-offset-1" : "opacity-60"}`}
                    style={{ background: tag.bg, color: tag.text, borderColor: active ? tag.text : "transparent", ringColor: tag.text }}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photo drop zone */}
          <div className="border-2 border-dashed border-border rounded-xl p-4 text-center text-[12px] text-[#9b9a97] hover:border-primary/40 transition-colors cursor-pointer">
            <Paperclip size={16} className="mx-auto mb-1 text-[#d1d1cf]" />
            Перетащите фото или <span className="text-primary">выберите файл</span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-[13px] font-medium text-[#787774] hover:text-[#1a1a1a] transition-colors">Отмена</button>
          <button onClick={handleCreate} disabled={!title.trim()}
            className="px-5 py-2 bg-primary text-white text-[13px] font-medium rounded-lg hover:bg-indigo-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Создать проблему
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Kanban ────────────────────────────────────────────────────────────────
function KanbanBoard({ issues, onStatusChange }: { issues: Issue[]; onStatusChange: (id: string, s: Status) => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const statuses: Status[] = ["new", "in_progress", "review", "resolved", "closed"];

  return (
    <div className="flex-1 overflow-x-auto p-5">
      <div className="flex gap-4 h-full min-w-max">
        {statuses.map(status => {
          const cfg = STATUS_CFG[status];
          const col = issues.filter(i => i.status === status);
          return (
            <div
              key={status}
              className="w-72 flex flex-col rounded-xl bg-secondary border border-border overflow-hidden"
              onDragOver={e => e.preventDefault()}
              onDrop={() => { if (dragId) onStatusChange(dragId, status); setDragId(null); }}
            >
              <div className="px-3 py-2.5 border-b border-border flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ background: cfg.dot }} />
                <span className="text-[13px] font-semibold text-[#1a1a1a]">{cfg.label}</span>
                <span className="ml-auto text-[12px] text-[#787774] bg-white border border-border rounded-full px-2">{col.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {col.map(issue => {
                  const assignee = USERS.find(u => u.id === issue.assigneeId);
                  return (
                    <div
                      key={issue.id}
                      draggable
                      onDragStart={() => setDragId(issue.id)}
                      className="bg-white rounded-xl p-3 border border-border shadow-sm hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing select-none"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <IssueId id={issue.id} />
                        <PriorityBadge priority={issue.priority} />
                      </div>
                      <p className="text-[13px] font-medium text-[#1a1a1a] leading-snug mb-2 line-clamp-2">{issue.title}</p>
                      {issue.tagIds.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-2">
                          {issue.tagIds.slice(0, 2).map(tid => { const t = TAGS.find(t => t.id === tid); return t ? <TagChip key={tid} tag={t} /> : null; })}
                        </div>
                      )}
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[11px] text-[#9b9a97]">{issue.createdAt}</span>
                        {assignee ? <Avatar user={assignee} /> : <div className="w-6 h-6 rounded-full border-2 border-dashed border-border" />}
                      </div>
                    </div>
                  );
                })}
                {col.length === 0 && (
                  <div className="py-6 text-center text-[12px] text-[#9b9a97]">
                    <Circle size={20} strokeWidth={1} className="mx-auto mb-1 text-[#d1d1cf]" />
                    Нет задач
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Analytics ─────────────────────────────────────────────────────────────
function Analytics({ issues }: { issues: Issue[] }) {
  const metrics = [
    { label: "Всего проблем", value: issues.length, icon: FileText, color: "#4f46e5" },
    { label: "Открыто", value: issues.filter(i => ["new","in_progress"].includes(i.status)).length, icon: AlertCircle, color: "#f5a623" },
    { label: "Решено за месяц", value: issues.filter(i => i.status === "resolved").length, icon: CheckCircle2, color: "#30a46c" },
    { label: "Критичных", value: issues.filter(i => i.priority === "critical").length, icon: Zap, color: "#e5484d" },
    { label: "MTTR (дней)", value: "3.4", icon: Clock, color: "#8b5cf6" },
  ];
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <h1 className="text-[22px] font-semibold text-[#1a1a1a] mb-6">Аналитика</h1>

      {/* Metric cards */}
      <div className="grid grid-cols-5 gap-4 mb-6">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white border border-border rounded-xl p-4 shadow-sm">
            <div className="flex items-start justify-between mb-3">
              <span className="text-[12px] text-[#787774]">{label}</span>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: color + "15" }}>
                <Icon size={14} style={{ color }} />
              </div>
            </div>
            <div className="text-[28px] font-bold" style={{ color }}>{value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-5 mb-5">
        {/* Line chart */}
        <div className="col-span-2 bg-white border border-border rounded-xl p-4 shadow-sm">
          <h3 className="text-[13px] font-semibold text-[#1a1a1a] mb-4">Динамика проблем</h3>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={ANALYTICS_TIME}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eaeae8" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#787774" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#787774" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #eaeae8" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="created" stroke="#4f46e5" strokeWidth={2} dot={false} name="Создано" />
              <Line type="monotone" dataKey="resolved" stroke="#30a46c" strokeWidth={2} dot={false} name="Решено" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Donut */}
        <div className="bg-white border border-border rounded-xl p-4 shadow-sm">
          <h3 className="text-[13px] font-semibold text-[#1a1a1a] mb-4">По статусам</h3>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={PIE_DATA} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={2}>
                {PIE_DATA.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #eaeae8" }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1 mt-1">
            {PIE_DATA.map(d => (
              <div key={d.name} className="flex items-center gap-2 text-[11px] text-[#787774]">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: d.color }} />
                <span className="flex-1">{d.name}</span>
                <span className="font-medium text-[#1a1a1a]">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bar chart */}
      <div className="bg-white border border-border rounded-xl p-4 shadow-sm">
        <h3 className="text-[13px] font-semibold text-[#1a1a1a] mb-4">Топ каталогов по числу дефектов</h3>
        <ResponsiveContainer width="100%" height={140}>
          <BarChart data={CATALOG_BAR} layout="vertical">
            <XAxis type="number" tick={{ fontSize: 11, fill: "#787774" }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#787774" }} axisLine={false} tickLine={false} width={80} />
            <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #eaeae8" }} />
            <Bar dataKey="value" fill="#4f46e5" radius={[0, 4, 4, 0]} name="Дефектов" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─── Admin panel ───────────────────────────────────────────────────────────
function AdminPanel() {
  const [tab, setTab] = useState<"users" | "roles" | "catalogs" | "tags">("users");
  const ROLE_MAP: Record<string, string> = { operator: "Оператор", engineer: "Инженер", admin: "Администратор" };
  const RIGHTS = [
    ["Создать проблему", true, true, true],
    ["Редактировать проблему", false, true, true],
    ["Удалить проблему", false, false, true],
    ["Назначить ответственного", false, true, true],
    ["Изменить статус", false, true, true],
    ["Управлять пользователями", false, false, true],
    ["Управлять каталогами", false, false, true],
    ["Просмотр аналитики", false, true, true],
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <h1 className="text-[22px] font-semibold text-[#1a1a1a] mb-5">Администрирование</h1>
      <div className="flex items-center gap-1 mb-5 border-b border-border">
        {(["users","roles","catalogs","tags"] as const).map(t => {
          const labels = { users: "Пользователи", roles: "Роли и права", catalogs: "Каталоги", tags: "Теги" };
          return (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-[13px] font-medium border-b-2 -mb-px transition-colors ${tab === t ? "border-primary text-primary" : "border-transparent text-[#787774] hover:text-[#1a1a1a]"}`}
            >{labels[t]}</button>
          );
        })}
        {tab === "users" && <button className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-[12px] font-medium rounded-lg hover:bg-indigo-600 transition-colors mb-2"><Plus size={12} /> Пригласить</button>}
      </div>

      {tab === "users" && (
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-border">{["Пользователь","E-mail","Роль","Статус","Добавлен",""].map(h => <th key={h} className="text-left px-4 py-2.5 text-[12px] text-[#787774] font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {USERS.map(u => (
              <tr key={u.id} className="border-b border-border hover:bg-secondary transition-colors">
                <td className="px-4 py-3"><div className="flex items-center gap-2.5"><Avatar user={u} /><span className="font-medium text-[#1a1a1a]">{u.name}</span></div></td>
                <td className="px-4 py-3 text-[#787774]">{u.email}</td>
                <td className="px-4 py-3">
                  <select defaultValue={u.role} className="text-[12px] bg-secondary border border-border rounded-lg px-2 py-1 outline-none">
                    {Object.entries(ROLE_MAP).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${u.active ? "text-green-600" : "text-[#9b9a97]"}`}>
                    <div className={`w-1.5 h-1.5 rounded-full ${u.active ? "bg-green-500" : "bg-[#d1d1cf]"}`} />
                    {u.active ? "Активен" : "Неактивен"}
                  </span>
                </td>
                <td className="px-4 py-3 text-[#787774] text-[12px]">2024-01-{String(u.id * 7).padStart(2,"0")}</td>
                <td className="px-4 py-3"><button className="p-1.5 rounded hover:bg-accent text-[#787774]"><MoreHorizontal size={14} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === "roles" && (
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-border"><th className="text-left px-4 py-2.5 text-[12px] text-[#787774] font-medium">Действие</th>{["Оператор","Инженер","Администратор"].map(r => <th key={r} className="text-center px-4 py-2.5 text-[12px] text-[#787774] font-medium">{r}</th>)}</tr></thead>
          <tbody>
            {RIGHTS.map(([action, ...perms]) => (
              <tr key={action as string} className="border-b border-border hover:bg-secondary transition-colors">
                <td className="px-4 py-3 text-[#1a1a1a]">{action as string}</td>
                {(perms as boolean[]).map((p, i) => (
                  <td key={i} className="px-4 py-3 text-center">
                    {p ? <Check size={14} className="mx-auto text-green-600" /> : <X size={14} className="mx-auto text-[#d1d1cf]" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === "catalogs" && (
        <div className="space-y-2 max-w-md">
          {CATALOGS.map(c => (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3 bg-white border border-border rounded-xl hover:border-primary/30 transition-colors" style={{ marginLeft: c.parentId ? 24 : 0 }}>
              <Folder size={14} className="text-[#787774]" />
              <span className="text-[13px] font-medium text-[#1a1a1a] flex-1">{c.name}</span>
              {c.parentId && <span className="text-[11px] text-[#9b9a97]">↳ {CATALOGS.find(p => p.id === c.parentId)?.name}</span>}
              <button className="p-1 rounded hover:bg-secondary text-[#787774]"><Edit2 size={12} /></button>
              <button className="p-1 rounded hover:bg-secondary text-[#9b9a97]"><Trash2 size={12} /></button>
            </div>
          ))}
          <button className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-primary border-2 border-dashed border-primary/30 rounded-xl w-full hover:bg-primary/5 transition-colors">
            <Plus size={14} /> Добавить каталог
          </button>
        </div>
      )}

      {tab === "tags" && (
        <div className="space-y-2 max-w-md">
          {TAGS.map(tag => (
            <div key={tag.id} className="flex items-center gap-3 px-4 py-3 bg-white border border-border rounded-xl">
              <TagChip tag={tag} />
              <span className="text-[13px] text-[#1a1a1a] flex-1">{tag.name}</span>
              <span className="text-[12px] text-[#9b9a97]">{INIT_ISSUES.filter(i => i.tagIds.includes(tag.id)).length} задач</span>
              <button className="p-1 rounded hover:bg-secondary text-[#787774]"><Edit2 size={12} /></button>
              <button className="p-1 rounded hover:bg-secondary text-[#9b9a97]"><Trash2 size={12} /></button>
            </div>
          ))}
          <button className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-primary border-2 border-dashed border-primary/30 rounded-xl w-full hover:bg-primary/5 transition-colors">
            <Plus size={14} /> Создать тег
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Notifications ─────────────────────────────────────────────────────────
function Notifications({ notifs }: { notifs: typeof NOTIFS }) {
  const icons: Record<string, React.ReactNode> = {
    assign:  <UserCheck size={14} className="text-primary" />,
    status:  <RefreshCw size={14} className="text-amber-500" />,
    comment: <FileText size={14} className="text-[#787774]" />,
    resolve: <CheckCircle2 size={14} className="text-green-600" />,
  };
  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-2xl">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-[22px] font-semibold text-[#1a1a1a]">Уведомления</h1>
        <button className="text-[13px] text-primary hover:underline">Отметить все прочитанными</button>
      </div>
      <div className="space-y-1">
        {notifs.map(n => (
          <div key={n.id} className={`flex items-start gap-3 px-4 py-3 rounded-xl transition-colors ${n.read ? "opacity-60" : "bg-primary/5 border border-primary/10"}`}>
            <div className="w-8 h-8 rounded-full bg-white border border-border flex items-center justify-center shrink-0">
              {icons[n.icon]}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-[#1a1a1a]">{n.text}</p>
              <p className="text-[11px] text-[#9b9a97] mt-0.5">{n.time}</p>
            </div>
            {!n.read && <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Audit log ─────────────────────────────────────────────────────────────
function AuditLog() {
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-[22px] font-semibold text-[#1a1a1a]">Журнал аудита</h1>
        <div className="flex items-center gap-2">
          <select className="text-[12px] bg-secondary border border-border rounded-lg px-2 py-1.5 outline-none">
            <option>Все пользователи</option>
            {USERS.map(u => <option key={u.id}>{u.name}</option>)}
          </select>
          <select className="text-[12px] bg-secondary border border-border rounded-lg px-2 py-1.5 outline-none">
            <option>Все типы</option>
            <option>Создание</option>
            <option>Изменение статуса</option>
            <option>Назначение</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        {AUDIT_LOG.map(entry => {
          const user = USERS.find(u => u.id === entry.userId);
          return (
            <div key={entry.id} className="flex items-center gap-4 px-4 py-3 bg-white border border-border rounded-xl hover:border-primary/20 transition-colors">
              {user && <Avatar user={user} />}
              <div className="flex-1 min-w-0">
                <span className="text-[13px] text-[#1a1a1a]">{user?.name} — <span className="text-[#787774]">{entry.action}</span></span>
              </div>
              <IssueId id={entry.resource} />
              {entry.detail && <span className="text-[12px] text-[#9b9a97] italic">{entry.detail}</span>}
              <span className="text-[12px] text-[#9b9a97] whitespace-nowrap shrink-0">{entry.time}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Profile ───────────────────────────────────────────────────────────────
function Profile() {
  const me = USERS[0];
  const ROLE_MAP: Record<string, string> = { operator: "Оператор", engineer: "Инженер", admin: "Администратор" };
  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-lg">
      <h1 className="text-[22px] font-semibold text-[#1a1a1a] mb-6">Профиль</h1>
      <div className="bg-white border border-border rounded-2xl p-5 mb-4">
        <div className="flex items-center gap-4 mb-5">
          <Avatar user={me} size="lg" />
          <div>
            <p className="text-[16px] font-semibold text-[#1a1a1a]">{me.name}</p>
            <p className="text-[13px] text-[#787774]">{ROLE_MAP[me.role]}</p>
          </div>
          <button className="ml-auto text-[12px] text-primary flex items-center gap-1 hover:underline"><Image size={12} /> Сменить фото</button>
        </div>
        {[["Имя", me.name], ["E-mail", me.email], ["Роль", ROLE_MAP[me.role]]].map(([label, val]) => (
          <div key={label} className="mb-3">
            <label className="text-[12px] text-[#787774] font-medium">{label}</label>
            <input defaultValue={val} readOnly={label === "Роль"} className="w-full mt-1 text-[13px] bg-secondary border border-border rounded-lg px-3 py-2 outline-none focus:border-primary/50 transition-colors" />
          </div>
        ))}
        <button className="mt-1 text-[13px] text-primary hover:underline">Сменить пароль</button>
      </div>
      <div className="bg-white border border-border rounded-2xl p-5">
        <h3 className="text-[14px] font-semibold text-[#1a1a1a] mb-4">Уведомления</h3>
        {[["Назначение задачи", true], ["Изменение статуса", true], ["Новые комментарии", false], ["Еженедельный дайджест", true]].map(([label, checked]) => (
          <div key={label as string} className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
            <span className="text-[13px] text-[#1a1a1a]">{label as string}</span>
            <div className={`w-9 h-5 rounded-full relative cursor-pointer transition-colors ${checked ? "bg-primary" : "bg-[#d1d1cf]"}`}>
              <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-all ${checked ? "left-4" : "left-0.5"}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Command palette ───────────────────────────────────────────────────────
function CommandPalette({ issues, onClose, onSelectIssue }: { issues: Issue[]; onClose: () => void; onSelectIssue: (id: string) => void }) {
  const [q, setQ] = useState("");
  const filtered = q.length > 1 ? issues.filter(i => i.title.toLowerCase().includes(q.toLowerCase()) || i.id.toLowerCase().includes(q.toLowerCase())) : issues.slice(0, 5);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24">
      <div className="absolute inset-0 bg-black/25 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-[540px] overflow-hidden border border-border">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search size={16} className="text-[#787774] shrink-0" />
          <input
            autoFocus value={q} onChange={e => setQ(e.target.value)}
            placeholder="Поиск по проблемам, каталогам, действиям…"
            className="flex-1 text-[14px] outline-none text-[#1a1a1a] placeholder-[#9b9a97]"
          />
          <kbd className="text-[10px] bg-secondary border border-border rounded px-1.5 py-0.5 text-[#787774]">ESC</kbd>
        </div>
        <div className="py-1 max-h-80 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#9b9a97]">Ничего не найдено</div>
          ) : (
            filtered.map(issue => (
              <button
                key={issue.id}
                onClick={() => { onSelectIssue(issue.id); onClose(); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-secondary transition-colors text-left"
              >
                <StatusBadge status={issue.status} />
                <span className="flex-1 text-[13px] text-[#1a1a1a] truncate">{issue.title}</span>
                <IssueId id={issue.id} />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Login ─────────────────────────────────────────────────────────────────
function LoginPage({ onSubmit, error }: { onSubmit: (email: string, pass: string) => void; error?: string | null }) {
  const [email, setEmail] = useState("a.ivanov@factory.ru");
  const [pass, setPass] = useState("demo1234");
  const [busy, setBusy] = useState(false);
  const submit = async () => { setBusy(true); await onSubmit(email, pass); setBusy(false); };
  return (
    <div className="min-h-screen bg-secondary flex items-center justify-center relative overflow-hidden">
      {/* Ambient blob */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-100 rounded-full blur-3xl opacity-60 translate-x-32 -translate-y-32 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-violet-100 rounded-full blur-3xl opacity-40 -translate-x-20 translate-y-20 pointer-events-none" />

      <div className="relative w-[400px]">
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Zap size={22} className="text-white" />
          </div>
          <h1 className="text-[24px] font-bold text-[#1a1a1a]">ТехКонтроль</h1>
          <p className="text-[14px] text-[#787774] mt-1">Учёт производственных дефектов</p>
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-sm border border-border">
          <h2 className="text-[18px] font-semibold text-[#1a1a1a] mb-6">Войти в систему</h2>
          <div className="space-y-4 mb-6">
            <div>
              <label className="text-[12px] text-[#787774] font-medium block mb-1.5">E-mail</label>
              <div className="flex items-center gap-2 bg-secondary border border-border rounded-lg px-3 py-2.5 focus-within:border-primary/50 transition-colors">
                <User size={14} className="text-[#9b9a97] shrink-0" />
                <input value={email} onChange={e => setEmail(e.target.value)} placeholder="you@factory.ru"
                  className="flex-1 bg-transparent text-[13px] text-[#1a1a1a] outline-none placeholder-[#9b9a97]" />
              </div>
            </div>
            <div>
              <label className="text-[12px] text-[#787774] font-medium block mb-1.5">Пароль</label>
              <div className="flex items-center gap-2 bg-secondary border border-border rounded-lg px-3 py-2.5 focus-within:border-primary/50 transition-colors">
                <Shield size={14} className="text-[#9b9a97] shrink-0" />
                <input type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Введите пароль"
                  onKeyDown={e => { if (e.key === "Enter") submit(); }}
                  className="flex-1 bg-transparent text-[13px] text-[#1a1a1a] outline-none placeholder-[#9b9a97]" />
              </div>
            </div>
          </div>
          {error && <div className="mb-3 text-[12px] text-[#e5484d] bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</div>}
          <button onClick={submit} disabled={busy} className="w-full py-2.5 bg-primary text-white text-[14px] font-semibold rounded-lg hover:bg-indigo-600 transition-colors shadow-sm disabled:opacity-60">
            {busy ? "Вход…" : "Войти"}
          </button>
          <div className="flex items-center justify-between mt-4">
            <button className="text-[12px] text-[#787774] hover:text-primary transition-colors">Забыли пароль?</button>
            <button className="text-[12px] text-[#787774] hover:text-primary transition-colors flex items-center gap-1"><Link2 size={11} /> Войти по SSO</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── App ───────────────────────────────────────────────────────────────────
export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [view, setView] = useState<View>("issues");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedCatalog, setSelectedCatalog] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [notifs, setNotifs] = useState<typeof NOTIFS>([]);

  const unread = notifs.filter(n => !n.read).length;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setShowPalette(true); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const doLogin = async (email: string, password: string) => {
    if (DEMO) {
      // No backend: use the built-in seed data.
      CURRENT_USER = USERS[0];
      setIssues(INIT_ISSUES);
      setNotifs(NOTIFS);
      setLoggedIn(true);
      return;
    }
    try {
      setAuthError(null);
      await api.login(email, password);
      const data = await api.bootstrap();
      USERS = data.users;
      CATALOGS = data.catalogs;
      TAGS = data.tags;
      AUDIT_LOG = data.audit;
      CURRENT_USER = data.me;
      setIssues(data.issues);
      setNotifs(data.notifications);
      setLoggedIn(true);
    } catch (e: any) {
      setAuthError(e?.message || "Не удалось войти");
    }
  };

  const handleStatusChange = (id: string, status: Status) => {
    setIssues(prev => prev.map(i => i.id === id ? { ...i, status } : i));
    if (!DEMO) api.updateIssue(id, { status }).catch(() => {});
  };
  const handleCreate = async (data: any) => {
    if (DEMO) {
      const created: Issue = {
        id: `ERR-${1050 + Math.floor(Math.random() * 900)}`,
        status: "new", authorId: CURRENT_USER?.id ?? 1, comments: [],
        createdAt: new Date().toISOString().slice(0, 10), ...data,
      };
      setIssues(prev => [created, ...prev]);
      setShowCreate(false);
      return;
    }
    try {
      const created = await api.createIssue(data);
      setIssues(prev => [created, ...prev]);
      setShowCreate(false);
    } catch (e: any) {
      alert("Не удалось создать проблему: " + (e?.message || ""));
    }
  };
  const handleAddComment = async (issueId: string, text: string) => {
    if (DEMO) {
      const c = { id: Date.now(), userId: CURRENT_USER?.id ?? 1, text,
                  createdAt: new Date().toLocaleString("ru-RU") };
      setIssues(prev => prev.map(i => i.id === issueId
        ? { ...i, comments: [...i.comments, c] } : i));
      return;
    }
    try {
      const c = await api.addComment(issueId, text);
      setIssues(prev => prev.map(i => i.id === issueId
        ? { ...i, comments: [...i.comments, c] } : i));
    } catch (e: any) {
      alert("Не удалось отправить комментарий: " + (e?.message || ""));
    }
  };

  const filteredIssues = selectedCatalog ? issues.filter(i => i.catalogId === selectedCatalog) : issues;

  const getBreadcrumbs = () => {
    const base = ["ТехКонтроль"];
    const viewLabels: Partial<Record<View, string>> = {
      issues: "Все проблемы", my_issues: "Мои задачи", kanban: "Канбан",
      analytics: "Аналитика", admin: "Администрирование", tags: "Теги",
      profile: "Профиль", notifications: "Уведомления", audit: "Журнал аудита",
    };
    if (selectedCatalog && (view === "issues" || view === "my_issues")) {
      const cat = CATALOGS.find(c => c.id === selectedCatalog);
      if (cat?.parentId) {
        const parent = CATALOGS.find(c => c.id === cat.parentId);
        if (parent) base.push(parent.name);
      }
      if (cat) base.push(cat.name);
    } else {
      base.push(viewLabels[view] ?? view);
    }
    return base;
  };

  const selectedIssue = issues.find(i => i.id === selectedIssueId) ?? null;

  if (!loggedIn) return (
    <div className="size-full" style={{ fontFamily: "'Inter', sans-serif" }}>
      <LoginPage onSubmit={doLogin} error={authError} />
    </div>
  );

  return (
    <div className="size-full flex flex-col bg-background text-foreground overflow-hidden" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className="flex flex-1 min-h-0">
        <Sidebar
          view={view} setView={v => { setView(v); setSelectedIssueId(null); }}
          selectedCatalog={selectedCatalog}
          setSelectedCatalog={id => { setSelectedCatalog(id); setSelectedIssueId(null); }}
          onCreateIssue={() => setShowCreate(true)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <Topbar
            breadcrumbs={getBreadcrumbs()}
            view={view} setView={setView}
            onSearch={() => setShowPalette(true)}
            unread={unread}
          />

          <div className="flex flex-1 min-h-0">
            <div className="flex-1 flex flex-col min-w-0">
              {(view === "issues" || view === "my_issues") && (
                <IssueList
                  issues={filteredIssues}
                  onSelectIssue={id => setSelectedIssueId(id)}
                  myOnly={view === "my_issues"}
                />
              )}
              {view === "kanban"    && <KanbanBoard issues={issues} onStatusChange={handleStatusChange} />}
              {view === "analytics" && <Analytics issues={issues} />}
              {view === "admin"     && <AdminPanel />}
              {view === "tags"      && <div className="flex-1 p-6"><h1 className="text-[22px] font-semibold mb-5">Управление тегами</h1><div className="space-y-2 max-w-md">{TAGS.map(tag => (<div key={tag.id} className="flex items-center gap-3 px-4 py-3 bg-white border border-border rounded-xl"><TagChip tag={tag} /><span className="text-[13px] flex-1">{tag.name}</span><span className="text-[12px] text-[#9b9a97]">{issues.filter(i=>i.tagIds.includes(tag.id)).length} задач</span><button className="p-1 rounded hover:bg-secondary text-[#787774]"><Edit2 size={12}/></button><button className="p-1 rounded hover:bg-secondary text-[#9b9a97]"><Trash2 size={12}/></button></div>))}<button className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-primary border-2 border-dashed border-primary/30 rounded-xl w-full hover:bg-primary/5 transition-colors"><Plus size={14}/>Создать тег</button></div></div>}
              {view === "profile"       && <Profile />}
              {view === "notifications" && <Notifications notifs={notifs} />}
              {view === "audit"         && <AuditLog />}
            </div>

            {selectedIssue && (view === "issues" || view === "my_issues") && (
              <IssuePanel
                issue={selectedIssue}
                onClose={() => setSelectedIssueId(null)}
                onStatusChange={handleStatusChange}
                onAddComment={handleAddComment}
              />
            )}
          </div>
        </div>
      </div>

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onCreate={handleCreate} />}
      {showPalette && <CommandPalette issues={issues} onClose={() => setShowPalette(false)} onSelectIssue={id => { setSelectedIssueId(id); setView("issues"); }} />}
    </div>
  );
}
