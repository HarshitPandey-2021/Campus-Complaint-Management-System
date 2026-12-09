import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signupApi } from "../api.js";
import { PASSWORD_EXAMPLE, PASSWORD_HINT, validatePassword } from "../utils/validators.js";
import PasswordStrengthPanel from "../components/common/PasswordStrengthPanel.jsx";
import PasswordInput from "../components/common/PasswordInput.jsx";
import AuthLayout from "../components/common/AuthLayout.jsx";
import { labelCls, inputCls, pwdInputCls, btnCls, errorCls, successCls } from "../utils/authStyles";

export default function SignupPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    roll: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "student",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPwdPanel, setShowPwdPanel] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!validatePassword(form.password)) {
      setError(PASSWORD_HINT);
      return;
    }

    setLoading(true);
    try {
      const isStudent = form.role === "student";
      await signupApi(
        form.name.trim(),
        isStudent ? form.roll.trim() : "",
        form.email.trim(),
        form.password,
        form.role
      );
      setSuccess(true);
      setTimeout(() => navigate("/login"), 1500);
    } catch (err) {
      setError(err.message || "Signup failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const roleBtn = (active) =>
    `py-2 text-sm font-semibold rounded-lg transition-all duration-200 ${
      active ? "bg-[var(--primary)] text-white shadow" : "text-[var(--text-muted)] hover:text-[var(--primary)]"
    }`;

  return (
    <AuthLayout
      title={form.role === "student" ? "Student sign up" : "Admin sign up"}
      subtitle="Create your account to lodge and track complaints."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-[var(--primary)] hover:underline">
            Login here
          </Link>
          {form.role === "student" && (
            <span className="block mt-3 text-xs text-[var(--text-light)]">
              Admin accounts are managed by system administrators
            </span>
          )}
        </>
      }
    >
      {error && <div role="alert" className={errorCls}>{error}</div>}
      {success && <div role="status" className={successCls}>Signup successful! Redirecting to login...</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className={labelCls}>Sign up as</span>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]">
            <button
              type="button"
              className={roleBtn(form.role === "student")}
              onClick={() => {
                setForm((prev) => ({ ...prev, role: "student" }));
                setError("");
              }}
            >
              Student
            </button>
            <button
              type="button"
              className={roleBtn(form.role === "admin")}
              onClick={() => {
                setForm((prev) => ({ ...prev, role: "admin", roll: "" }));
                setError("");
              }}
            >
              Admin
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="name" className={labelCls}>Full name <span className="text-[var(--error)]">*</span></label>
          <input
            id="name"
            name="name"
            placeholder="Enter your full name"
            className={inputCls}
            onChange={handleChange}
            value={form.name}
            required
            autoComplete="name"
          />
        </div>

        {form.role === "student" && (
          <div className="animate-fadeIn">
            <label htmlFor="roll" className={labelCls}>Roll number <span className="text-[var(--error)]">*</span></label>
            <input
              id="roll"
              name="roll"
              placeholder="Enter your roll number"
              className={inputCls}
              onChange={handleChange}
              value={form.roll}
              required
            />
          </div>
        )}

        <div>
          <label htmlFor="email" className={labelCls}>Email <span className="text-[var(--error)]">*</span></label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="Enter your email address"
            className={inputCls}
            onChange={handleChange}
            value={form.email}
            required
            autoComplete="email"
          />
        </div>

        <div>
          <label className={labelCls}>Password <span className="text-[var(--error)]">*</span></label>
          <PasswordInput
            name="password"
            placeholder={PASSWORD_EXAMPLE}
            value={form.password}
            onChange={handleChange}
            required
            onFocus={() => setShowPwdPanel(true)}
            onBlur={() => setShowPwdPanel(false)}
            inputClassName={pwdInputCls}
            autoComplete="new-password"
          />
          {showPwdPanel && (
            <div className="mt-2 animate-fadeIn">
              <PasswordStrengthPanel password={form.password} />
            </div>
          )}
          <p className="text-xs text-[var(--text-muted)] mt-1">
            <span className="underline decoration-dotted cursor-help" title={PASSWORD_EXAMPLE}>
              {PASSWORD_HINT}
            </span>
          </p>
        </div>

        <div>
          <label className={labelCls}>Confirm password <span className="text-[var(--error)]">*</span></label>
          <PasswordInput
            name="confirmPassword"
            placeholder="Re-enter your password"
            value={form.confirmPassword}
            onChange={handleChange}
            required
            inputClassName={pwdInputCls}
            autoComplete="new-password"
          />
        </div>

        <button type="submit" disabled={loading || success} className={`${btnCls} mt-2`}>
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Creating Account...
            </span>
          ) : form.role === "student" ? (
            "Create Student Account"
          ) : (
            "Create Admin Account"
          )}
        </button>
      </form>
    </AuthLayout>
  );
}