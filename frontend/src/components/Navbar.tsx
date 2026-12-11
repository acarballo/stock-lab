import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ADMIN_LINK, getActiveLocation, NAV_SECTIONS } from "../lib/navigation";

export function Navbar() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  const active = getActiveLocation(pathname);
  const activeSection = NAV_SECTIONS.find((section) => section.key === active.section);
  const adminActive = active.section === "admin";

  useEffect(() => {
    if (!mobileOpen) return;

    function handlePointer(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setMobileOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [mobileOpen]);

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <nav
      ref={navRef}
      aria-label="Navegación principal"
      className="bg-gray-900 border-b border-gray-700"
    >
      <div className="mx-auto flex max-w-screen-xl items-center gap-8 px-6 py-3">
        <Link
          to="/"
          onClick={closeMobile}
          className="flex items-center gap-2 text-white font-bold text-lg tracking-tight"
        >
          <img src="/logo-dark.png" alt="" className="h-9 w-9 object-contain" aria-hidden="true" />
          Stock Lab
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {NAV_SECTIONS.map((section) => {
            const isActive = active.section === section.key;

            return (
              <Link
                key={section.key}
                to={section.items[0].to}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive ? "bg-gray-800 text-white" : "text-gray-400 hover:text-white"
                }`}
              >
                {section.label}
              </Link>
            );
          })}
        </div>

        <Link
          to={ADMIN_LINK.to}
          aria-current={adminActive ? "page" : undefined}
          className={`ml-auto hidden border-l border-gray-700 pl-5 text-sm font-medium transition-colors md:block ${
            adminActive ? "text-white" : "text-gray-400 hover:text-white"
          }`}
        >
          {ADMIN_LINK.label}
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          aria-label={mobileOpen ? "Cerrar menú" : "Abrir menú"}
          className="ml-auto rounded-lg border border-gray-700 px-3 py-1.5 text-gray-300 md:hidden"
        >
          {mobileOpen ? "✕" : "☰"}
        </button>
      </div>

      {activeSection && (
        <div className="hidden border-t border-gray-800 md:block">
          <div className="mx-auto flex max-w-screen-xl gap-6 px-6">
            {activeSection.items.map((item) => {
              const isActive = active.itemTo === item.to;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  className={`border-b-2 py-2 text-sm transition-colors ${
                    isActive
                      ? "border-indigo-500 text-white"
                      : "border-transparent text-gray-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {mobileOpen && (
        <div id="mobile-navigation" className="border-t border-gray-800 px-6 py-4 md:hidden">
          <div className="space-y-4">
            {NAV_SECTIONS.map((section) => (
              <div key={section.key}>
                <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">
                  {section.label}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const isActive = active.itemTo === item.to;

                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={closeMobile}
                        aria-current={isActive ? "page" : undefined}
                        className={`block rounded-lg px-3 py-2 text-sm ${
                          isActive
                            ? "bg-gray-800 text-white"
                            : "text-gray-400 hover:bg-gray-800 hover:text-white"
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="border-t border-gray-800 pt-3">
              <Link
                to={ADMIN_LINK.to}
                onClick={closeMobile}
                aria-current={adminActive ? "page" : undefined}
                className={`block rounded-lg px-3 py-2 text-sm ${
                  adminActive
                    ? "bg-gray-800 text-white"
                    : "text-gray-400 hover:bg-gray-800 hover:text-white"
                }`}
              >
                {ADMIN_LINK.label}
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
