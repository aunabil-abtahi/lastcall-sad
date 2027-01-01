"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Ban,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldOff,
  Users as UsersIcon,
} from "lucide-react";
import { ApiError, useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorBanner,
  SuccessToast,
} from "@/components/StateViews";
import { StatusBadge } from "@/components/StatusBadge";
import { useConfirm } from "@/components/useConfirm";
import { formatDhakaDateTime } from "@/lib/format";
import type { AccountStatus, SellerType, UserRole, VerificationStatus } from "@/lib/types";
import { AdminShell } from "../_components/AdminShell";

interface AdminUserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  can_sell_individual: boolean;
  account_status: AccountStatus;
  created_at: string;
  city: string | null;
  area: string | null;
  seller_type: SellerType | null;
  business_name: string | null;
  verification_status: VerificationStatus | null;
}

export default function AdminUsersPage() {
  const { apiFetch, user: currentAdmin } = useAuth();
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const latestRequest = useRef(0);
  const { confirm, confirmDialog } = useConfirm();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Search on the server after a pause in typing, because the page only holds the newest accounts
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchTerm(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadUsers = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (roleFilter) qs.set("role", roleFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (searchTerm) qs.set("q", searchTerm);
      const res = await apiFetch<{ users: AdminUserRow[] }>(
        `/api/admin/users${qs.toString() ? `?${qs.toString()}` : ""}`
      );
      if (requestId === latestRequest.current) setUsers(res.users ?? []);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(err instanceof ApiError ? err.message : "Could not load users.");
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [apiFetch, roleFilter, statusFilter, searchTerm]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);


  const updateStatus = async (target: AdminUserRow, nextStatus: AccountStatus) => {
    if (nextStatus !== "active") {
      const accepted = await confirm({
        title: `${nextStatus === "blocked" ? "Block" : "Suspend"} ${target.full_name}?`,
        message: `${target.email} will be signed out right away and cannot sign in until you reactivate the account.`,
        confirmLabel: nextStatus === "blocked" ? "Block account" : "Suspend account",
        danger: true,
      });
      if (!accepted) return;
    }
    setBusyId(target.id);
    setError(null);
    setToast(null);
    try {
      await apiFetch("/api/admin/users", {
        method: "PATCH",
        json: {
          user_id: target.id,
          account_status: nextStatus,
        },
      });
      setToast(
        nextStatus === "active"
          ? `${target.email} can sign in again.`
          : `${target.email} is ${nextStatus} and signed out.`
      );
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update account status.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell
      title="Users"
      subtitle="Suspending or blocking an account signs the person out right away."
      actions={
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D6] bg-white px-3 py-2 text-xs font-semibold text-[#162040] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      }
    >
      {confirmDialog}
      {/* Filters & Search */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-[#E5E0D6] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "", label: "All Roles" },
            { key: "buyer", label: "Buyers" },
            { key: "seller", label: "Sellers" },
            { key: "admin", label: "Admins" },
          ].map((r) => (
            <button
              key={r.key || "all"}
              type="button"
              onClick={() => setRoleFilter(r.key)}
              aria-pressed={roleFilter === r.key}
              className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                roleFilter === r.key
                  ? "border-[#162040] bg-[#162040] text-white"
                  : "border-[#E5E0D6] bg-[#FAF8F5] text-[#4B5563] hover:bg-[#F2EFE9]"
              }`}
            >
              {r.label}
            </button>
          ))}

          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#162040]"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users by name, email or business"
            placeholder="Search name, email, business..."
            className="w-full rounded-lg border border-[#E5E0D6] bg-[#FAF8F5] py-1.5 pl-9 pr-3 text-xs text-[#111827] placeholder:text-[#667085] focus:border-[#162040] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} className="mb-5" />}
      {toast && (
        <SuccessToast
          title="Account updated"
          message={toast}
          onDismiss={() => setToast(null)}
          className="mb-5"
        />
      )}

      {loading && users.length === 0 ? (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E5E0D6] bg-white" />
      ) : users.length === 0 ? (
        <EmptyState
          title="No matching users"
          description="Try another role, status or search."
          icon={<UsersIcon className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E5E0D6] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E0D6] bg-[#FAF8F5] font-mono text-[11px] uppercase tracking-wider text-[#667085]">
                  <th className="px-5 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role &amp; business</th>
                  <th className="px-4 py-3 font-semibold">Area</th>
                  <th className="px-4 py-3 font-semibold">Account Status</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D6]">
                {users.map((u) => {
                  const isSelf = currentAdmin?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#162040]">
                          {u.full_name}
                          {isSelf && (
                            <span className="ml-2 rounded bg-[#E9F7F1] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0B7A57]">
                              YOU
                            </span>
                          )}
                        </p>
                        <p className="font-mono text-xs text-[#667085]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#162040] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-white">
                            {u.role}
                          </span>
                          {u.can_sell_individual && (
                            <span className="rounded border border-[#C97A10]/35 bg-[#FEF6E6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A5106]">
                              RESELLER
                            </span>
                          )}
                        </div>
                        {u.seller_type && (
                          <p className="mt-1 text-xs text-[#4B5563]">
                            {u.business_name || u.seller_type.replace(/_/g, " ")} (
                            {u.verification_status})
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4B5563]">
                        {u.area ? `${u.area}, ${u.city}` : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={u.account_status} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#667085] tabular-nums">
                        {formatDhakaDateTime(u.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {isSelf ? (
                          <span className="font-mono text-[11px] text-[#667085]">Your account</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {u.account_status !== "active" && (
                              <button
                                type="button"
                                disabled={busyId === u.id}
                                onClick={() => void updateStatus(u, "active")}
                                className="inline-flex items-center gap-1 rounded-md bg-[#0B7A57] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#096347] disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                <span>Reactivate</span>
                              </button>
                            )}
                            {u.account_status !== "suspended" && (
                              <button
                                type="button"
                                disabled={busyId === u.id}
                                onClick={() => void updateStatus(u, "suspended")}
                                className="inline-flex items-center gap-1 rounded-md border border-[#C97A10]/45 bg-[#FEF6E6] px-2.5 py-1 text-xs font-semibold text-[#8A5106] hover:bg-[#FDEBC8] disabled:opacity-50 cursor-pointer"
                              >
                                <ShieldOff className="h-3 w-3" aria-hidden="true" />
                                <span>Suspend</span>
                              </button>
                            )}
                            {u.account_status !== "blocked" && (
                              <button
                                type="button"
                                disabled={busyId === u.id}
                                onClick={() => void updateStatus(u, "blocked")}
                                className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/40 bg-[#FDECEC] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FAD6D6] disabled:opacity-50 cursor-pointer"
                              >
                                <Ban className="h-3 w-3" aria-hidden="true" />
                                <span>Block</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
