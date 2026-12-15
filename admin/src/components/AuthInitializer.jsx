import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { saveAdminSession, getHomeURL } from "../utils/tokenUtils.js";
import {
  API_BASE,
  apiFetch,
  notifySessionTransferComplete,
  receiveSessionTransferCode,
  restoreAdminSession,
} from "../utils/apiClient.js";

export default function AuthInitializer({ children }) {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    let active = true;
    const handleExpired = () => {
      localStorage.removeItem("ccms-admin-session");
      window.location.assign(`${getHomeURL().replace(/\/$/, "")}/login`);
    };
    window.addEventListener("ccms:session-expired", handleExpired);
    async function initialize() {
      const params = new URLSearchParams(window.location.search);
      if (params.has("code")) {
        params.delete("code");
        window.history.replaceState(
          {},
          document.title,
          `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`
        );
      }

      try {
        const code = await receiveSessionTransferCode();
        let sessionUser = null;
        if (code) {
          const response = await apiFetch(
            `${API_BASE}/auth/exchange-session-code`,
            {
              method: "POST",
              body: JSON.stringify({ code }),
            }
          );
          if (!response.ok) throw new Error("Session transfer failed");
          sessionUser = (await response.json()).user;
        }
        if (!sessionUser) sessionUser = await restoreAdminSession();
        if (!["admin", "super-admin"].includes(sessionUser?.role)) {
          throw new Error("No valid admin session");
        }
        saveAdminSession(sessionUser);
        if (code) notifySessionTransferComplete();
        if (active && code) navigateRef.current("/dashboard", { replace: true });
      } catch {
        if (active) setError("Session initialization failed. Please sign in again.");
      } finally {
        if (active) setIsReady(true);
      }
    }

    initialize();
    return () => {
      active = false;
      window.removeEventListener("ccms:session-expired", handleExpired);
    };
  }, []);

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-indigo-500 mx-auto mb-6"></div>
          <p className="text-gray-300 text-lg font-semibold">
            Initializing admin session...
          </p>
          <p className="text-gray-500 text-sm mt-2">Please wait</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <div className="text-center max-w-md">
          <div className="bg-red-900/20 border border-red-700 rounded-lg p-6 mb-6">
            <h2 className="text-xl font-semibold text-red-400 mb-2">
              Session Error
            </h2>
            <p className="text-gray-300">{error}</p>
          </div>
          <a
            href={`${getHomeURL().replace(/\/$/, "")}/login`}
            className="px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors inline-block font-semibold"
          >
            Return to Login
          </a>
        </div>
      </div>
    );
  }

  return children;
}
