import { createContext, useContext, useEffect, useState } from "react";
import {
  API_BASE,
  apiFetch,
  loginApi,
  restoreSession,
  signupApi,
} from "../api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((sessionUser) => {
        if (active) setUser(sessionUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const handleExpired = () => setUser(null);
    window.addEventListener("ccms:session-expired", handleExpired);
    return () => {
      active = false;
      window.removeEventListener("ccms:session-expired", handleExpired);
    };
  }, []);

  const login = async (credentials) => {
    const result = await loginApi(credentials.email, credentials.password);
    setUser(result.user);
    return result;
  };

  const logout = async () => {
    try {
      await apiFetch(`${API_BASE}/auth/logout`, { method: "POST" });
    } finally {
      setUser(null);
      window.location.replace("/");
    }
  };

  const signup = async (userData) => {
    const result = await signupApi(
      userData.name,
      userData.roll || userData.rollno,
      userData.email,
      userData.password
    );
    setUser(result.user);
    return result;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, isAuthenticated: Boolean(user), login, logout, signup }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
