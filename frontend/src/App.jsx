import React from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import Register from "./pages/Register";
import Verify from "./pages/Verify";
import History from "./pages/History";
import Admin from "./pages/Admin";

export default function App() {
  return (
    <BrowserRouter>
      <nav>
        <NavLink to="/">Verify</NavLink>{" | "}
        <NavLink to="/register">Register</NavLink>{" | "}
        <NavLink to="/history">History</NavLink>{" | "}
        <NavLink to="/admin">Admin</NavLink>
      </nav>

      <Routes>
        <Route path="/" element={<Verify />} />
        <Route path="/register" element={<Register />} />
        <Route path="/history" element={<History />} />
        <Route path="/admin" element={<Admin />} />
      </Routes>
    </BrowserRouter>
  );
}
