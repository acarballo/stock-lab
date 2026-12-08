import { useParams } from "react-router-dom";
import { useQuotes } from "../hooks/useQuotes";
import { PriceChart } from "../components/PriceChart";
import { StatCard } from "../components/StatCard";
import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { SymbolProfile } from "../lib/api";
import { formatPrice } from "../lib/currency";
import { calculatePe, epsCurrency } from "../lib/valuation";

export function Symbol() {
  const { symbol = "" } = useParams();
  const { data: quotes, loading } = useQuotes(symbol, 90);
  const [profile, setProfile] = useState<SymbolProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    apiClient
      .getSymbol(symbol)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {
        if (!cancelled) setProfileError("No se pudo cargar el perfil del símbolo");
      });
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const lastQuote = quotes[quotes.length - 1];
  const currentPrice = lastQuote?.close ?? null;
  const trailingPe =
    calculatePe(currentPrice, profile?.trailingEps ?? null, profile?.currency) ??
    profile?.peRatio ??
    null;
  const forwardPe =
    calculatePe(currentPrice, profile?.forwardEps ?? null, profile?.currency) ??
    profile?.forwardPeRatio ??
    null;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-white text-2xl font-bold">{symbol}</h1>
        {profile && (
          <p className="text-gray-400 text-sm mt-1">
            {profile.name} · {profile.sector} · {profile.industry}
          </p>
        )}
      </div>

      {profile && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <StatCard
            label="Precio"
            value={formatPrice(lastQuote?.close ?? null, profile?.currency)}
          />
          <StatCard label="P/E trail." value={trailingPe?.toFixed(2) ?? "—"} />
          <StatCard label="Beta" value={profile.beta?.toFixed(2) ?? "—"} />
          <StatCard
            label="Div. Yield"
            value={profile.dividendYield ? `${(profile.dividendYield * 100).toFixed(2)}%` : "—"}
          />
          <StatCard
            label="52W High"
            value={formatPrice(profile?.fiftyTwoWeekHigh, profile?.currency)}
          />
          <StatCard
            label="52W Low"
            value={formatPrice(profile?.fiftyTwoWeekLow, profile?.currency)}
          />
        </div>
      )}

      {profile && (
        <div className="bg-gray-800 rounded-xl p-4">
          <h3 className="text-gray-300 text-sm font-medium mb-3">Valoración</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="P/E forward" value={forwardPe?.toFixed(2) ?? "—"} />
            <StatCard
              label="EPS trailing"
              value={formatPrice(profile.trailingEps, epsCurrency(profile.currency))}
            />
            <StatCard
              label="EPS forward"
              value={formatPrice(profile.forwardEps, epsCurrency(profile.currency))}
            />
          </div>
          <p className="text-gray-500 text-xs mt-3">
            PER calculado con el último precio y el EPS de Yahoo. Si el EPS no es positivo se
            muestra —.
          </p>
        </div>
      )}

      {profileError && <div className="text-sm text-red-400">{profileError}</div>}

      {loading ? (
        <div className="text-gray-400">Cargando gráfica...</div>
      ) : (
        <PriceChart data={quotes} symbol={symbol} currency={profile?.currency} />
      )}

      {profile?.description && (
        <div className="bg-gray-800 rounded-xl p-4">
          <h3 className="text-gray-300 text-sm font-medium mb-2">Descripción</h3>
          <p className="text-gray-400 text-sm leading-relaxed line-clamp-4">
            {profile.description}
          </p>
        </div>
      )}
    </div>
  );
}
