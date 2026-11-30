import axios from "axios";

/**
 * Construye un mensaje de error con el contexto suficiente para identificar
 * la llamada que falló (host, HTTP status, código y URL), sin headers ni tokens.
 */
export function describeFetchError(err: unknown, context: string): string {
  if (axios.isAxiosError(err)) {
    const parts = [context];
    const status = err.response?.status;
    if (status) parts.push(`HTTP ${status}`);
    if (err.code) parts.push(err.code);

    const method = err.config?.method?.toUpperCase();
    const url = err.config?.url;
    if (url) parts.push(`${method ? `${method} ` : ""}${url}`);

    return `${parts.join(" · ")}: ${err.message}`;
  }

  if (err instanceof Error) {
    return `${context}: ${err.message}`;
  }

  return `${context}: ${String(err)}`;
}
