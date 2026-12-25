import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigate,
} from "react-router-dom";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import Graph from "./pages/Graph";
import Planner from "./pages/Planner";
import Practice from "./pages/Practice";
import Progress from "./pages/Progress";
import Educator from "./pages/Educator";
import Preferences from "./pages/Preferences";
import "./index.css";

// Temporary front-end check. Replace with your real auth session.
const isLoggedIn = () => sessionStorage.getItem("loggedIn") === "yes";

function RequireAuth() {
  return isLoggedIn() ? <Outlet /> : <Navigate to="/login" replace />;
}

const API = "http://127.0.0.1:8000";

function Login() {
  const navigate = useNavigate();
  return (
    <AuthPage
      onSubmit={async (_mode, data) => {
        const signingUp = Boolean(data.name);
        try {
          const res = await fetch(`${API}/auth/${signingUp ? "register" : "login"}`, {
            method: "POST",
            headers: signingUp ? { "Content-Type": "application/json" } : undefined,
            body: signingUp
              ? JSON.stringify(data)
              : new URLSearchParams({ username: data.email, password: data.password }),
          });
          const out = await res.json();
          if (!res.ok) {
            alert(typeof out.detail === "string" ? out.detail : JSON.stringify(out.detail));
          } else if (signingUp) {
            alert(out.message);
          } else {
            sessionStorage.setItem("token", out.access_token);
            sessionStorage.setItem("loggedIn", "yes");
            navigate("/", { replace: true });
          }
        } catch {
          alert("Cannot reach the backend. Is it running?");
        }
      }}
    />
  );
}

function VerifyEmail() {
  const [message, setMessage] = useState("Verifying...");
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    fetch(`${API}/auth/verify_email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((out) => setMessage(out.message ?? String(out.detail)))
      .catch(() => setMessage("Cannot reach the backend."));
  }, []);
  return <p>{message} <a href="/login">Go to sign in</a></p>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="graph" element={<Graph />} />
            <Route path="planner" element={<Planner />} />
            <Route path="practice" element={<Practice />} />
            <Route path="progress" element={<Progress />} />
            <Route path="educator" element={<Educator />} />
            <Route path="preferences" element={<Preferences />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
