"use client";

import { useState } from "react";
import { Play, Database, Eye, Table2, Layers } from "lucide-react";
import type { SqlExecutionResult, SqlTableMeta } from "@/lib/types";

interface SqlLabPanelProps {
  initialTables: SqlTableMeta[];
}

const DEFAULT_QUERY = `SELECT
  id,
  slug,
  brand_name,
  sector,
  sub_sector,
  cash_balance,
  credit_limit
FROM dim_business
ORDER BY id;`;

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function SqlLabPanel({ initialTables }: SqlLabPanelProps) {
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [result, setResult] = useState<SqlExecutionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [selectedTable, setSelectedTable] = useState<SqlTableMeta | null>(
    initialTables[0] ?? null
  );

  async function executeQuery(sqlToRun: string) {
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
      setError("Network error while running SQL query.");
      setResult(null);
    } finally {
      setRunning(false);
    }
  }

  function handlePreview(table: SqlTableMeta) {
    const previewQuery = `SELECT * FROM ${table.table_name} LIMIT 25;`;
    setSelectedTable(table);
    setQuery(previewQuery);
    void executeQuery(previewQuery);
  }

  const filteredTables = initialTables.filter((t) =>
    t.table_name.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2DACD] pb-5">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#B45F24]">
            Interactive PostgreSQL Sandbox
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-[#1C1714]">
            Holding SQL Lab
          </h1>
          <p className="text-sm text-[#5C4B3E]">
            Query live operational tables and Star Schema views directly with{" "}
            <span className="font-mono">SELECT</span> or{" "}
            <span className="font-mono">WITH</span>.
          </p>
        </div>
        <div className="px-3 py-1.5 border border-[#E2DACD] bg-white text-xs font-mono text-[#5C4B3E] whitespace-nowrap">
          Read-Only · Max 200 rows · 4s timeout
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pure SQL Box + Results */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          <div className="border border-[#E2DACD] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-[#5C4B3E]">
                SQL Query Editor
              </span>
              <button
                type="button"
                onClick={() => void executeQuery(query)}
                disabled={running}
                className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#1C1714] text-[#F7F4EE] text-xs font-mono uppercase tracking-wider hover:bg-[#332A24] disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? "Running..." : "Run Query"}
              </button>
            </div>

            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={8}
              spellCheck={false}
              className="w-full p-3 border border-[#E2DACD] bg-[#FAF7F2] font-mono text-xs sm:text-sm text-[#1C1714] focus:outline-none focus:border-[#1C1714]"
              placeholder="SELECT * FROM dim_business;"
            />

            {error && (
              <div className="p-3 border border-red-300 bg-red-50 text-xs font-mono text-red-800">
                {error}
              </div>
            )}
          </div>

          {result && (
            <div className="border border-[#E2DACD] bg-white">
              <div className="px-4 py-3 border-b border-[#E2DACD] bg-[#FAF7F2] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#5C4B3E]">
                <span>
                  {result.row_count} row{result.row_count === 1 ? "" : "s"}
                  {result.truncated ? " (capped at 200)" : ""}
                </span>
                <span>{result.duration_ms} ms</span>
              </div>

              {result.rows.length === 0 ? (
                <div className="p-6 text-xs font-mono text-[#5C4B3E]">
                  Query returned 0 rows.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[480px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                      <tr>
                        {result.columns.map((col) => (
                          <th
                            key={col}
                            className="px-3 py-2 font-mono font-semibold text-[#1C1714] whitespace-nowrap"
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
                          className="border-b border-[#EFECE4] hover:bg-[#FAF7F2]"
                        >
                          {result.columns.map((col) => (
                            <td
                              key={col}
                              className="px-3 py-2 font-mono text-[#1C1714] whitespace-nowrap max-w-[320px] truncate"
                            >
                              {formatCell(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Tables & Views Explorer */}
        <aside className="lg:col-span-4 border border-[#E2DACD] bg-white p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#1C1714]">
              <Database className="w-3.5 h-3.5 text-[#B45F24]" />
              <span>Tables &amp; Views ({initialTables.length})</span>
            </div>
          </div>

          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter schema objects..."
            className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] text-xs font-mono focus:outline-none focus:border-[#1C1714]"
          />

          <div className="max-h-[300px] overflow-y-auto divide-y divide-[#EFECE4] border border-[#EFECE4]">
            {filteredTables.map((tbl) => {
              const isView = tbl.table_type === "VIEW";
              const isSelected = selectedTable?.table_name === tbl.table_name;
              return (
                <div
                  key={tbl.table_name}
                  className={`p-2 flex items-center justify-between gap-2 text-xs ${
                    isSelected ? "bg-[#FAF7F2]" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTable(tbl)}
                    className="flex items-center gap-1.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    {isView ? (
                      <Layers className="w-3.5 h-3.5 text-[#B45F24] shrink-0" />
                    ) : (
                      <Table2 className="w-3.5 h-3.5 text-[#5C4B3E] shrink-0" />
                    )}
                    <span className="font-mono truncate text-[#1C1714]">
                      {tbl.table_name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreview(tbl)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#E2DACD] bg-white text-[11px] font-mono text-[#5C4B3E] hover:text-[#1C1714] hover:border-[#1C1714] shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    Preview
                  </button>
                </div>
              );
            })}
          </div>

          {selectedTable && (
            <div className="border-t border-[#E2DACD] pt-3 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5C4B3E]">
                Columns · {selectedTable.table_name}
              </div>
              <div className="max-h-[180px] overflow-y-auto space-y-1 text-[11px] font-mono">
                {selectedTable.columns.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between gap-2 text-[#1C1714]"
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="text-[#5C4B3E] shrink-0">{c.type}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
