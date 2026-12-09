import React, { useState } from "react";
import { Link } from "react-router-dom";
import { loginApi } from "../api.js";
import PasswordInput from "../components/common/PasswordInput.jsx";
import AuthLayout from "../components/common/AuthLayout.jsx";
import { labelCls, inputCls, pwdInputCls, btnCls, errorCls } from "../utils/authStyles";

const ADMIN_APP_URL =
  import.meta.env.VITE_ADMIN_APP_URL || "http://localhost:5173";
const USER_APP_URL =
  import.meta.env.VITE_USER_APP_URL || "http://localhost:3001";
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError("");
  }

  function buildUserAuthUrl(token, refreshToken, user) {
    const payload = {
      token,
      refreshToken: refreshToken || null,
      user,
      timestamp: Date.now(),
    };
    const encoded = encodeURIComponent(JSON.stringify(payload));
    const base = USER_APP_URL.replace(/\/+$/, "");
    return `${base}/?auth=${encoded}`;
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password) {
      setError("Please enter email and password.");
      return;
    }

    setLoading(true);
    try {
      const resp = await loginApi(form.email.trim(), form.password);

      if (!resp || !resp.user || !resp.token) {
        setError("Invalid response from server.");
        return;
      }

      const { user, token, refreshToken } = resp;

      if (user.role === "admin") {
        const adminUser = {
          id: user.id || user._id?.toString() || user.userId,
          name: user.name,
          email: user.email,
          role: user.role,
        };

        const codeResp = await fetch(`${API_BASE}/auth/admin-session-code`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            refreshToken: refreshToken || null,
            user: adminUser,
          }),
        });

        if (!codeResp.ok) {
          setError("Failed to create admin session. Please try again.");
          return;
        }

        const { code } = await codeResp.json();
        window.location.href = `${ADMIN_APP_URL}?code=${code}`;
        return;
      }

      if (user.role === "student") {
        const studentUser = {
          id: user.id || user._id?.toString() || user.userId,
          name: user.name,
          email: user.email,
          role: user.role,
          roll: user.roll || null,
        };
        window.location.href = buildUserAuthUrl(token, refreshToken || null, studentUser);
        return;
      }

      setError(`Unsupported role: ${user.role}`);
    } catch (err) {
      setError(err.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to lodge a complaint or follow its status."
      footer={
        <>
          New user?{" "}
          <Link to="/signup" className="font-semibold text-[var(--primary)] hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {error && <div role="alert" className={errorCls}>{error}</div>}

      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label htmlFor="email" className={labelCls}>Email</label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="Enter your email address"
            className={inputCls}
            onChange={handleChange}
            value={form.email}
            required
            disabled={loading}
            autoComplete="email"
          />
        </div>

        <div>
          <label htmlFor="password" className={labelCls}>Password</label>
          <PasswordInput
            name="password"
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            disabled={loading}
            required
            inputClassName={pwdInputCls}
          />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-sm font-semibold text-[var(--primary)] hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        <button type="submit" disabled={loading} className={btnCls}>
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Logging in...
            </span>
          ) : (
            "Login"
          )}
        </button>
      </form>
    </AuthLayout>
  );
}