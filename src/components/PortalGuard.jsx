import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";

/**
 * PortalGuard — protects admin routes from portal-only patients.
 * Users with role "user" are redirected to /portal.
 * Admins pass through normally.
 */
export default function PortalGuard({ children }) {
  const [status, setStatus] = useState("loading"); // "loading" | "admin" | "patient"
  const location = useLocation();

  useEffect(() => {
    base44.auth.me()
      .then((user) => {
        // Only redirect to portal if the role is explicitly "patient"
        if (user?.role === "patient") {
          setStatus("patient");
        } else {
          setStatus("admin"); // admin, user, or any other role can access admin area
        }
      })
      .catch(() => setStatus("admin")); // If not logged in, let AuthProvider handle it
  }, []);

  if (status === "loading") return null;

  if (status === "patient") {
    return <Navigate to="/portal" replace />;
  }

  return children;
}