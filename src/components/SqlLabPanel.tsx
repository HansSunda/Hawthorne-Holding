"use client";

import { useState, useMemo, useRef } from "react";
import {
  Play,
  Download,
  Trash2,
  Database,
  Table2,
  Eye,
  ChevronRight,
  ChevronDown,
  Search,
} from "lucide-react";
import type { SqlExecutionResult, SqlTableMeta } from "@/lib/types";

interface SqlLabPanelProps {
  initialTables: SqlTableMeta[];
  defaultQuery?: string;
  brandTitle?: string;
  dark?: boolean;
}

const DEFAULT_HOLDING_QUERY = `-- Write a SELECT or WITH query, or click Preview on any table/view on the left
SELECT
  id,
  slug,
  brand_name,
  sector,
  cash_balance
FROM public.dim_business
ORDER BY id
LIMIT 20;`;

function formatCellValue(val: unknown): { text: string; isNumeric: boolean } {
  if (val === null || val === undefined)
    return { text: "NULL", isNumeric: false };
  if (typeof val === "boolean")
    return { text: val ? "true" : "false", isNumeric: false };
  if (typeof val === "number") {
    return {
      text: Number.isInteger(val) ? val.toLocaleString("en-US") : String(val),
      isNumeric: true,
    };
  }
  if (typeof val === "object")
    return { text: JSON.stringify(val), isNumeric: false };
  return { text: String(val), isNumeric: false };
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function SqlLabPanel({
  initialTables,
  defaultQuery = DEFAULT_HOLDING_QUERY,
  brandTitle,
  dark = false,
}: SqlLabPanelProps) {
  const [query, setQuery] = useState(defaultQuery);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SqlExecutionResult | null>(null);

  const [filterKind, setFilterKind] = useState<"all" | "VIEW" | "BASE TABLE">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [expandedTable, setExpandedTable] = useState<string | null>(null);
  const [activePreviewTable, setActivePreviewTable] = useState<string | null>(
    null
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const viewsCount = initialTables.filter((t) => t.table_type === "VIEW").length;
  const tablesCount = initialTables.filter(
    (t) => t.table_type === "BASE TABLE"
  ).length;

  const filteredTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialTables.filter((t) => {
      if (filterKind !== "all" && t.table_type !== filterKind) return false;
      if (!q) return true;
      return (
        t.table_name.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [initialTables, filterKind, search]);

  async function executeQuery(sqlToRun: string) {
    if (!sqlToRun.trim()) {
      setError("Enter a SELECT or WITH query first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/analytics/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: sqlToRun }),
      });
      const data = (await res.json()) as SqlExecutionResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Query execution failed.");
        setResult(null);
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while executing SQL query.");
      setResult(null);
    } finally {
      setRunning(false);
    }
  }

  function handlePreviewTable(tableName: string) {
    const previewQuery = `SELECT *\nFROM public.${tableName}\nLIMIT 20;`;
    setActivePreviewTable(tableName);
    setQuery(previewQuery);
    void executeQuery(previewQuery);
  }

  function handleInsertText(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      setQuery((prev) => `${prev} ${snippet}`);
      return;
    }
    const start = el.selectionStart ?? query.length;
    const end = el.selectionEnd ?? query.length;
    setQuery(query.slice(0, start) + snippet + query.slice(end));
  }

  function handleDownloadCsv() {
    if (!result || result.columns.length === 0) return;
    const lines = [result.columns.map(escapeCsvCell).join(",")];
    for (const row of result.rows) {
      lines.push(
        result.columns.map((col) => escapeCsvCell(row[col])).join(",")
      );
    }
    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePreviewTable ?? "sql_lab_result"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div
        className={`flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-5 ${
          dark ? "border-[#262D3B]" : "border-[#E2DACD]"
        }`}
      >
        <div className="space-y-1">
          <h1
            className={`font-serif text-3xl tracking-tight ${
              dark ? "text-[#F2ECE1]" : "text-[#1C1714]"
            }`}
          >
            {brandTitle ? `${brandTitle} — SQL Lab` : "SQL Lab"}
          </h1>
          <p className={`text-sm ${dark ? "text-[#9AA4B2]" : "text-[#5C4B3E]"}`}>
            Live PostgreSQL query box &amp; database explorer for Star Schema
            views and operational tables.
          </p>
        </div>
        <div
          className={`px-3 py-1.5 border text-xs font-mono whitespace-nowrap ${
            dark
              ? "border-[#262D3B] bg-[#141820] text-[#9AA4B2]"
              : "border-[#E2DACD] bg-white text-[#5C4B3E]"
          }`}
        >
          Read-Only · Max 200 rows · 4s timeout
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Tables & Views Explorer */}
        <aside
          className={`lg:col-span-4 border p-4 space-y-3 ${
            dark
              ? "border-[#262D3B] bg-[#141820]"
              : "border-[#E2DACD] bg-white"
          }`}
        >
          <div
            className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider ${
              dark ? "text-[#F2ECE1]" : "text-[#1C1714]"
            }`}
          >
            <Database
              className={`w-3.5 h-3.5 ${
                dark ? "text-[#C8A252]" : "text-[#B45F24]"
              }`}
            />
            <span>TABLES &amp; VIEWS ({initialTables.length})</span>
          </div>

          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${
                dark ? "text-[#6E7887]" : "text-[#8C7A6B]"
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tables or columns..."
              className={`w-full pl-8 pr-2.5 py-1.5 border text-xs font-mono focus:outline-none ${
                dark
                  ? "border-[#262D3B] bg-[#191F29] text-[#F2ECE1] placeholder:text-[#6E7887] focus:border-[#C8A252]"
                  : "border-[#E2DACD] bg-[#F7F4EE] focus:border-[#1C1714]"
              }`}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
            {(
              [
                ["all", `All (${initialTables.length})`],
                ["VIEW", `Views (${viewsCount})`],
                ["BASE TABLE", `Tables (${tablesCount})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKind(k)}
                className={`py-1.5 border text-center cursor-pointer transition-colors ${
                  filterKind === k
                    ? dark
                      ? "bg-[#C8A252] text-[#0B0D11] border-[#C8A252] font-semibold"
                      : "bg-[#1C1714] text-[#F7F4EE] border-[#1C1714]"
                    : dark
                    ? "bg-[#191F29] text-[#9AA4B2] border-[#262D3B] hover:border-[#C8A252]"
                    : "bg-[#F7F4EE] text-[#5C4B3E] border-[#E2DACD]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div
            className={`max-h-[460px] overflow-y-auto divide-y border ${
              dark
                ? "divide-[#1E2430] border-[#262D3B]"
                : "divide-[#EFECE4] border-[#EFECE4]"
            }`}
          >
            {filteredTables.map((tbl) => {
              const isExpanded = expandedTable === tbl.table_name;
              const isView = tbl.table_type === "VIEW";
              return (
                <div
                  key={tbl.table_name}
                  className={dark ? "bg-[#141820]" : "bg-white"}
                >
                  <div className="px-2 py-2 flex items-center justify-between gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTable(isExpanded ? null : tbl.table_name)
                      }
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown
                          className={`w-3.5 h-3.5 shrink-0 ${
                            dark ? "text-[#9AA4B2]" : "text-[#5C4B3E]"
                          }`}
                        />
                      ) : (
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 ${
                            dark ? "text-[#9AA4B2]" : "text-[#5C4B3E]"
                          }`}
                        />
                      )}
                      <Table2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isView
                            ? dark
                              ? "text-[#C8A252]"
                              : "text-[#B45F24]"
                            : dark
                            ? "text-[#9AA4B2]"
                            : "text-[#5C4B3E]"
                        }`}
                      />
                      <span
                        className={`font-mono truncate ${
                          dark ? "text-[#F2ECE1]" : "text-[#1C1714]"
                        }`}
                      >
                        {tbl.table_name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreviewTable(tbl.table_name)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[11px] font-mono shrink-0 cursor-pointer transition-colors ${
                        dark
                          ? "border-[#262D3B] bg-[#191F29] text-[#9AA4B2] hover:text-[#E5C57B] hover:border-[#C8A252]"
                          : "border-[#E2DACD] bg-[#F7F4EE] text-[#5C4B3E] hover:text-[#1C1714] hover:border-[#1C1714]"
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      Preview
                    </button>
                  </div>

                  {isExpanded && (
                    <div
                      className={`px-6 pb-2.5 space-y-1 border-t ${
                        dark
                          ? "bg-[#101319] border-[#1E2430]"
                          : "bg-[#FAF7F2] border-[#EFECE4]"
                      }`}
                    >
                      {tbl.columns.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => handleInsertText(c.name)}
                          className="w-full flex items-center justify-between text-[11px] font-mono py-0.5 text-left hover:underline cursor-pointer"
                        >
                          <span
                            className={`truncate ${
                              dark ? "text-[#F2ECE1]" : "text-[#1C1714]"
                            }`}
                          >
                            {c.name}
                          </span>
                          <span
                            className={`shrink-0 ${
                              dark ? "text-[#6E7887]" : "text-[#8C7A6B]"
                            }`}
                          >
                            {c.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: SQL Editor + Results */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          <div
            className={`border p-4 space-y-3 ${
              dark
                ? "border-[#262D3B] bg-[#141820]"
                : "border-[#E2DACD] bg-white"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`text-xs font-mono uppercase tracking-wider ${
                  dark ? "text-[#9AA4B2]" : "text-[#5C4B3E]"
                }`}
              >
                SQL QUERY (CTRL+ENTER / CMD+ENTER TO RUN)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs font-mono cursor-pointer transition-colors ${
                    dark
                      ? "border-[#262D3B] bg-[#191F29] text-[#9AA4B2] hover:text-[#F2ECE1] hover:border-[#C8A252]"
                      : "border-[#E2DACD] bg-white text-[#5C4B3E] hover:text-[#1C1714]"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => void executeQuery(query)}
                  disabled={running}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-mono uppercase tracking-wider disabled:opacity-60 cursor-pointer transition-colors ${
                    dark
                      ? "bg-[#C8A252] text-[#0B0D11] font-semibold hover:bg-[#D8B464]"
                      : "bg-[#1C1714] text-[#F7F4EE] hover:bg-[#332A24]"
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  {running ? "Running..." : "Run Query"}
                </button>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void executeQuery(query);
                }
              }}
              rows={8}
              spellCheck={false}
              className={`w-full p-3 border font-mono text-xs sm:text-sm focus:outline-none ${
                dark
                  ? "border-[#262D3B] bg-[#0B0D11] text-[#F2ECE1] placeholder:text-[#6E7887] focus:border-[#C8A252]"
                  : "border-[#E2DACD] bg-[#FAF7F2] text-[#1C1714] focus:border-[#1C1714]"
              }`}
              placeholder="-- Write SELECT or WITH query here..."
            />

            {error && (
              <div
                className={`p-3 border text-xs font-mono ${
                  dark
                    ? "border-rose-700/60 bg-rose-950/60 text-rose-200"
                    : "border-red-300 bg-red-50 text-red-800"
                }`}
              >
                {error}
              </div>
            )}
          </div>

          <div
            className={`border ${
              dark
                ? "border-[#262D3B] bg-[#141820]"
                : "border-[#E2DACD] bg-white"
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-mono ${
                dark
                  ? "border-[#262D3B] bg-[#191F29] text-[#9AA4B2]"
                  : "border-[#E2DACD] bg-[#FAF7F2] text-[#5C4B3E]"
              }`}
            >
              <span>
                {result
                  ? `${result.row_count} row${
                      result.row_count === 1 ? "" : "s"
                    }${result.truncated ? " (capped at 200)" : ""} · ${
                      result.duration_ms
                    } ms`
                  : "Run a query or click Preview on any table/view to inspect rows"}
              </span>
              <button
                type="button"
                disabled={!result || result.rows.length === 0}
                onClick={handleDownloadCsv}
                className={`inline-flex items-center gap-1.5 px-3 py-1 border text-[11px] font-mono uppercase disabled:opacity-40 cursor-pointer ${
                  dark
                    ? "border-[#3A4354] bg-[#141820] text-[#F2ECE1] hover:border-[#C8A252]"
                    : "border-[#E2DACD] bg-white text-[#1C1714]"
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            {!result ? (
              <div
                className={`py-12 text-center text-xs font-mono ${
                  dark ? "text-[#6E7887]" : "text-[#8C7A6B]"
                }`}
              >
                No query executed yet.
              </div>
            ) : result.rows.length === 0 ? (
              <div
                className={`py-10 text-center text-xs font-mono ${
                  dark ? "text-[#9AA4B2]" : "text-[#5C4B3E]"
                }`}
              >
                Query returned 0 rows.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[460px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead
                    className={`sticky top-0 border-b ${
                      dark
                        ? "bg-[#191F29] border-[#262D3B]"
                        : "bg-[#EFECE4] border-[#E2DACD]"
                    }`}
                  >
                    <tr>
                      {result.columns.map((col) => (
                        <th
                          key={col}
                          className={`px-3 py-2 font-mono font-semibold whitespace-nowrap ${
                            dark ? "text-[#F2ECE1]" : "text-[#1C1714]"
                          }`}
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={`border-b ${
                          dark
                            ? "border-[#1E2430] text-[#F2ECE1] hover:bg-[#191F29]"
                            : "border-[#EFECE4] hover:bg-[#FAF7F2]"
                        }`}
                      >
                        {result.columns.map((col) => {
                          const cell = formatCellValue(row[col]);
                          return (
                            <td
                              key={col}
                              className={`px-3 py-2 font-mono whitespace-nowrap max-w-[300px] truncate ${
                                cell.isNumeric
                                  ? "tabular-nums text-right"
                                  : ""
                              }`}
                            >
                              {cell.text}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
