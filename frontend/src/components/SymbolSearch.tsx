import { useState, useRef, useEffect } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { SymbolSearchResult } from "../lib/api";

interface SymbolSearchProps {
  onAdded: () => void;
}

export function SymbolSearch({ onAdded }: SymbolSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SymbolSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);

  // Cerrar al hacer clic fuera
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Cancelar búsquedas pendientes al desmontar
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function handleQueryChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    setError(null);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    const requestId = ++requestIdRef.current;

    if (val.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiClient.searchSymbols(val.trim());
        if (requestIdRef.current !== requestId) return;
        setResults(data);
        setOpen(true);
      } catch (err) {
        if (requestIdRef.current === requestId) {
          setError(getApiErrorMessage(err, "Error buscando símbolos"));
        }
      } finally {
        if (requestIdRef.current === requestId) setLoading(false);
      }
    }, 400);
  }

  async function handleAdd(symbol: string) {
    setAdding(symbol);
    setError(null);
    try {
      await apiClient.addSymbol(symbol);
      setAdded((prev) => [...prev, symbol]);
      onAdded();
    } catch (err) {
      setError(getApiErrorMessage(err, `Error añadiendo ${symbol}`));
    } finally {
      setAdding(null);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Input */}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
        <input
          type="text"
          value={query}
          onChange={handleQueryChange}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Buscar por nombre o símbolo..."
          className="bg-gray-800 text-white text-sm rounded-lg pl-9 pr-4 py-2 w-72 outline-none border border-gray-700 focus:border-indigo-500 transition-colors"
        />
        {loading && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
            ⏳
          </span>
        )}
      </div>

      {/* Dropdown de resultados */}
      {open && results.length > 0 && (
        <div className="absolute right-0 top-full mt-1 w-96 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-700">
            <span className="text-gray-400 text-xs uppercase tracking-wide">
              Resultados — haz clic en + para añadir al seguimiento
            </span>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {results.map((r) => {
              const isAdded = added.includes(r.symbol);
              const isAdding = adding === r.symbol;

              return (
                <div
                  key={r.symbol}
                  className="flex items-center justify-between px-4 py-3 hover:bg-gray-700/50 transition-colors border-t border-gray-700/50 first:border-0"
                >
                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-indigo-400 font-bold text-sm">{r.symbol}</span>
                      {r.exchange && (
                        <span className="text-gray-500 text-xs bg-gray-700 px-1.5 py-0.5 rounded">
                          {r.exchange}
                        </span>
                      )}
                    </div>
                    <p className="text-gray-300 text-xs truncate mt-0.5">{r.name}</p>
                  </div>

                  {/* Botón añadir */}
                  <button
                    onClick={() => !isAdded && handleAdd(r.symbol)}
                    disabled={isAdding || isAdded}
                    className={`ml-3 flex-shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
                      isAdded
                        ? "bg-green-900/40 text-green-400 cursor-default"
                        : isAdding
                          ? "bg-gray-700 text-gray-400 cursor-wait"
                          : "bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                    }`}
                  >
                    {isAdded ? "✓ Añadido" : isAdding ? "..." : "+ Añadir"}
                  </button>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="px-4 py-2 border-t border-gray-700 text-red-400 text-xs">{error}</div>
          )}
        </div>
      )}

      {/* Sin resultados */}
      {open && !loading && query.length >= 2 && results.length === 0 && (
        <div className="absolute right-0 top-full mt-1 w-72 bg-gray-800 border border-gray-700 rounded-xl shadow-xl z-50 px-4 py-3">
          <p className="text-gray-400 text-sm">Sin resultados para "{query}"</p>
        </div>
      )}
    </div>
  );
}
