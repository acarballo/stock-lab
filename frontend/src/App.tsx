import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { Dashboard } from "./pages/Dashboard";
import { Symbol } from "./pages/Symbol";
import { Portfolio } from "./pages/Portfolio";
import { Forex } from "./pages/Forex";
import { DividendsReceived } from "./pages/DividendsReceived";
import { BankInterests } from "./pages/BankInterests";
import { DividendCalendar } from "./pages/DividendCalendar";
import { Tax } from "./pages/Tax";
import { Admin } from "./pages/Admin";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-900 text-white">
        <Navbar />
        <main className="max-w-screen-xl mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/symbol/:symbol" element={<Symbol />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/forex" element={<Forex />} />
            <Route path="/dividends-received" element={<DividendsReceived />} />
            <Route path="/interests" element={<BankInterests />} />
            <Route path="/dividend-calendar" element={<DividendCalendar />} />
            <Route path="/tax" element={<Tax />} />
            <Route path="/admin" element={<Admin />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
