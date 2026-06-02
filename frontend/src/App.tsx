import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { Dashboard } from "./pages/Dashboard";
import { Symbol } from "./pages/Symbol";
import { Portfolio } from "./pages/Portfolio";
import { Forex } from "./pages/Forex";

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
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
