import React, { useState } from "react";
import { Link } from "react-router-dom";
import { createSessionCode, loginApi } from "../api.js";
import PasswordInput from "../components/common/PasswordInput.jsx";
import AuthLayout from "../components/common/AuthLayout.jsx";
import { labelCls, inputCls, pwdInputCls, btnCls, errorCls } from "../utils/authStyles";
import { resolveAppUrl } from "../utils/resolveAppUrl.js";

const ADMIN_APP_URL =
  resolveAppUrl(
    import.meta.env.VITE_ADMIN_APP_URL ||
      (import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:5173`
        : "https://ccms-admin-rho.vercel.app"),
    window.location,
    import.meta.env.DEV
  );
const USER_APP_URL =
  resolveAppUrl(
    import.meta.env.VITE_USER_APP_URL ||
      (import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:3001`
        : "https://ccms-student.vercel.app"),
    window.location,
    import.meta.env.DEV
  );
export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError("");
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password) {
      setError("Please enter email and password.");
      return;
    }

    setLoading(true);
    const transferWindow = window.open("about:blank", "_blank");
    if (!transferWindow) {
      setLoading(false);
      setError("Allow pop-ups to securely open your portal.");
      return;
    }

    let transferCode = null;
    let transferOrigin = null;
    let targetBase = null;
    let codeSent = false;
    let transferTimeout;
    const handleTransferMessage = (event) => {
      if (event.source !== transferWindow || event.origin !== transferOrigin) return;
      if (
        event.data?.type === "ccms:session-transfer-ready" &&
        !codeSent &&
        transferCode
      ) {
        codeSent = true;
        transferWindow.postMessage(
          { type: "ccms:session-transfer-code", code: transferCode },
          transferOrigin
        );
      } else if (event.data?.type === "ccms:session-transfer-complete") {
        window.removeEventListener("message", handleTransferMessage);
        window.clearTimeout(transferTimeout);
        transferWindow.close();
        window.location.assign(targetBase);
      }
    };

    try {
      const resp = await loginApi(form.email.trim(), form.password);

      if (!resp || !resp.user) {
        throw new Error("Invalid response from server.");
      }

      const { user } = resp;
      const isAdmin = ["admin", "super-admin"].includes(user.role);
      if (!isAdmin && user.role !== "student") {
        throw new Error("Unsupported account role.");
      }

      const { code } = await createSessionCode(isAdmin);
      const target = isAdmin ? ADMIN_APP_URL : USER_APP_URL;
      targetBase = target.replace(/\/+$/, "");
      transferOrigin = new URL(targetBase).origin;
      transferCode = code;
      window.addEventListener("message", handleTransferMessage);
      transferTimeout = window.setTimeout(() => {
        window.removeEventListener("message", handleTransferMessage);
        transferWindow.close();
        setError("Portal handoff expired. Please sign in again.");
      }, 30000);
      transferWindow.location.replace(targetBase);
    } catch (err) {
      window.removeEventListener("message", handleTransferMessage);
      transferWindow.close();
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