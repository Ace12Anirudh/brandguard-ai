import React from "react";
import { Routes, Route, Link } from "react-router-dom";
import AuditForm from "./components/AuditForm.jsx";
import Report from "./components/Report.jsx";

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="bg-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="text-2xl font-bold text-sky-600">
            BrandGuard AI
          </Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-8">
        <Routes>
          <Route path="/" element={<AuditForm />} />
          <Route path="/report/:id" element={<Report />} />
        </Routes>
      </main>
    </div>
  );
}


