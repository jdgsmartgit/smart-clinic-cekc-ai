import React from "react";
import SuperAdminSidebar from "@/components/super-admin/SuperAdminSidebar";

export default function SuperAdminLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <SuperAdminSidebar />
      <main className="min-h-screen lg:ml-[260px]">
        {children}
      </main>
    </div>
  );
}