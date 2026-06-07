import { Link, useLocation } from "react-router-dom";

const links = [
  { to: "/", label: "Dashboard" },
  { to: "/portfolio", label: "Cartera" },
  { to: "/dividends-received", label: "Dividendos" },
  { to: "/forex", label: "Forex" },
];

export function Navbar() {
  const { pathname } = useLocation();

  return (
    <nav className="bg-gray-900 border-b border-gray-700 px-6 py-3 flex items-center gap-8">
      <span className="text-white font-bold text-lg tracking-tight">
        📈 Stock Lab
      </span>
      <div className="flex gap-4">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className={`text-sm font-medium transition-colors ${
              pathname === l.to
                ? "text-white"
                : "text-gray-400 hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
