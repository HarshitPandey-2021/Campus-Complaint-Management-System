import React, { createContext, useState, useEffect } from "react";
import {
  exchangeSessionCode,
  getHomeURL,
  logoutSession,
  receiveSessionTransferCode,
  restoreSession,
} from "../api.js";

export const AuthContext = createContext(null);

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const handleExpired = () => {
      setUser(null);
      setIsAuthenticated(false);
    };
    window.addEventListener("ccms:session-expired", handleExpired);
    const url = new URL(window.location.href);
    if (url.searchParams.has("code") || url.searchParams.has("auth")) {
      url.searchParams.delete("code");
      url.searchParams.delete("auth");
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    }

    async function initializeSession() {
      try {
        let sessionUser = null;
        const code = await receiveSessionTransferCode();
        if (code) {
          sessionUser = await exchangeSessionCode(code);
          if (sessionUser?.role !== "student") {
            throw new Error("This account cannot access the student portal");
          }
        } else {
          sessionUser = await restoreSession();
        }

        if (active) {
          setUser(sessionUser);
          setIsAuthenticated(Boolean(sessionUser));
        }
      } catch {
        if (active) {
          setUser(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initializeSession();
    return () => {
      active = false;
      window.removeEventListener("ccms:session-expired", handleExpired);
    };
  }, []);

  function login(userData) {
    if (userData?.role !== "student") {
      throw new Error("Student access only");
    }
    setUser(userData);
    setIsAuthenticated(true);
  }

  async function logout() {
    try {
      await logoutSession();
    } finally {
      setUser(null);
      setIsAuthenticated(false);
      window.location.href = getHomeURL();
    }
  }

  function updateUser(updates) {
    if (user) setUser({ ...user, ...updates });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-xl font-semibold text-gray-600 dark:text-gray-400">
          Loading...
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated, login, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}
