"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Bell,
  ChevronDown,
  Compass,
  Heart,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  Ticket,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { BrandMark } from "./BrandMark";
import { DhakaClockChip } from "./CountdownBadge";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, authenticated, unreadNotifications, logout, refresh } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const lastPathRef = useRef(pathname);

  // Keeps the unread badge and permissions current as people move around the site
  useEffect(() => {
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    if (authenticated) void refresh();
  }, [pathname, authenticated, refresh]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const canSell =
    user?.role === "seller" ||
    user?.role === "admin" ||
    Boolean(user?.can_sell_individual) ||
    user?.seller_profile?.verification_status === "approved";

  const isAdmin = user?.role === "admin";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname.startsWith("/listings");
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    router.push("/");
    router.refresh();
  };

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("")
    : "LC";

  const desktopLinks = [
    { href: "/", label: "Explore" },
    { href: "/my-tickets", label: "Wallet" },
    { href: "/orders", label: "Orders" },
    { href: "/community", label: "Community" },
    { href: "/leaderboard", label: "Leaderboard" },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 overflow-x-clip border-b border-[#E5E0D6] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          {/* Left: Brand + Desktop Nav */}
          <div className="flex min-w-0 items-center gap-3 lg:gap-4">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-[#162040]"
              aria-label="LastCall Marketplace Home"
            >
              <BrandMark size={34} />
              <span className="font-display text-lg font-bold leading-none tracking-tight text-[#162040] whitespace-nowrap">
                LastCall
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 lg:flex">
              {desktopLinks.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      isAdmin && item.href === "/leaderboard" ? "hidden xl:block" : ""
                    } ${
                      active
                        ? "text-[#C2410C] font-semibold"
                        : "text-[#52525B] hover:bg-[#FFF7ED] hover:text-[#18181B]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2.5 bottom-0.5 h-0.5 rounded-full bg-[#C2410C]"
                      />
                    )}
                  </Link>
                );
              })}

              {authenticated && canSell && (
                <Link
                  href="/seller/dashboard"
                  className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    isActive("/seller")
                      ? "text-[#C2410C] font-semibold"
                      : "text-[#52525B] hover:bg-[#FFF7ED] hover:text-[#18181B]"
                  }`}
                >
                  Seller Studio
                  {isActive("/seller") && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0.5 h-0.5 rounded-full bg-[#C2410C]"
                    />
                  )}
                </Link>
              )}

              {authenticated && isAdmin && (
                <Link
                  href="/admin"
                  className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    isActive("/admin")
                      ? "text-[#162040] font-semibold"
                      : "text-[#8A5106] hover:bg-[#FEF6E6] hover:text-[#8A5106]"
                  }`}
                >
                  Admin Desk
                  {isActive("/admin") && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0.5 h-0.5 rounded-full bg-[#C97A10]"
                    />
                  )}
                </Link>
              )}
            </nav>
          </div>

          {/* Right: Live Clock, Notifications, CTA & Auth */}
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden shrink-0 2xl:block">
              <DhakaClockChip />
            </span>

            {authenticated ? (
              <>
                <Link
                  href="/notifications"
                  aria-label={`Notifications (${unreadNotifications} unread)`}
                  className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E0D6] bg-white text-[#162040] transition-colors hover:bg-[#F2EFE9]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </Link>

                {canSell && (
                  <Link
                    href="/seller/listings/new"
                    className="hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg bg-[#C2410C] px-3 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] xl:inline-flex"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>List an Item</span>
                  </Link>
                )}

                {/* User Menu Dropdown */}
                <div className="relative shrink-0" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#E5E0D6] bg-white py-1 pr-2.5 pl-1 text-sm font-medium text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#162040] font-mono text-xs font-bold text-white">
                      {initials}
                    </span>
                    <span className="hidden max-w-[96px] truncate sm:inline">
                      {user?.full_name.split(" ")[0]}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#667085]" aria-hidden="true" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-64 rounded-xl border border-[#E5E0D6] bg-white p-1.5 shadow-lg"
                    >
                      <div className="border-b border-[#E5E0D6] px-3 py-2.5">
                        <p className="truncate text-sm font-semibold text-[#162040]">
                          {user?.full_name}
                        </p>
                        <p className="truncate font-mono text-xs text-[#667085]">{user?.email}</p>
                        <span className="mt-1.5 inline-block rounded bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#162040] capitalize">
                          {user?.role === "admin"
                            ? "Administrator"
                            : user?.seller_profile?.verification_status === "approved"
                              ? user.seller_profile.seller_type.replace(/_/g, " ")
                              : user?.can_sell_individual
                                ? "Buyer + Individual Reseller"
                                : "Buyer"}
                        </span>
                      </div>

                      <div className="py-1">
                        <DropdownLink
                          href="/orders"
                          icon={<Package className="h-4 w-4" />}
                          label="My Orders"
                          onClick={() => setMenuOpen(false)}
                        />
                        <DropdownLink
                          href="/my-tickets"
                          icon={<Ticket className="h-4 w-4" />}
                          label="Digital Ticket Wallet"
                          onClick={() => setMenuOpen(false)}
                        />
                        <DropdownLink
                          href="/recommendations"
                          icon={<Sparkles className="h-4 w-4" />}
                          label="For You"
                          onClick={() => setMenuOpen(false)}
                        />
                        <DropdownLink
                          href="/followed-sellers"
                          icon={<Heart className="h-4 w-4" />}
                          label="Followed Sellers"
                          onClick={() => setMenuOpen(false)}
                        />
                        <DropdownLink
                          href="/preferences"
                          icon={<SlidersHorizontal className="h-4 w-4" />}
                          label="Discovery Preferences"
                          onClick={() => setMenuOpen(false)}
                        />
                        <DropdownLink
                          href="/profile"
                          icon={<UserIcon className="h-4 w-4" />}
                          label="Account & Profile"
                          onClick={() => setMenuOpen(false)}
                        />
                      </div>

                      <div className="border-t border-[#E5E0D6] py-1">
                        {canSell ? (
                          <DropdownLink
                            href="/seller/dashboard"
                            icon={<Store className="h-4 w-4" />}
                            label="Seller Studio"
                            onClick={() => setMenuOpen(false)}
                          />
                        ) : (
                          <DropdownLink
                            href="/seller-apply"
                            icon={<Store className="h-4 w-4" />}
                            label="Apply as Seller / KYC"
                            onClick={() => setMenuOpen(false)}
                          />
                        )}
                        {isAdmin && (
                          <DropdownLink
                            href="/admin"
                            icon={<ShieldCheck className="h-4 w-4 text-[#C97A10]" />}
                            label="Admin Review Desk"
                            onClick={() => setMenuOpen(false)}
                          />
                        )}
                      </div>

                      <div className="border-t border-[#E5E0D6] pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#B91C1C] transition-colors hover:bg-[#FDECEC] cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-lg border border-[#E5E0D6] bg-white px-3.5 py-2 text-sm font-medium text-[#162040] transition-colors hover:bg-[#F2EFE9]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="hidden rounded-lg bg-[#C2410C] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] sm:inline-flex"
                >
                  Join Free
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Bottom navigation for phones and tablets (< lg) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E0D6] bg-white/98 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          <MobileTab
            href="/"
            label="Explore"
            active={isActive("/")}
            icon={<Compass className="h-5 w-5" />}
          />
          <MobileTab
            href="/my-tickets"
            label="Wallet"
            active={isActive("/my-tickets") || isActive("/orders")}
            icon={<Ticket className="h-5 w-5" />}
          />
          <MobileTab
            href={authenticated && canSell ? "/seller/dashboard" : "/leaderboard"}
            label={authenticated && canSell ? "Sell" : "Leaders"}
            active={
              authenticated && canSell
                ? isActive("/seller")
                : isActive("/leaderboard")
            }
            icon={
              authenticated && canSell ? (
                <Store className="h-5 w-5" />
              ) : (
                <Award className="h-5 w-5" />
              )
            }
          />
          <MobileTab
            href="/community"
            label="Community"
            active={isActive("/community")}
            icon={<MessageSquare className="h-5 w-5" />}
          />
          <MobileTab
            href={authenticated ? "/profile" : "/login"}
            label={authenticated ? "Profile" : "Sign In"}
            active={isActive("/profile") || isActive("/login")}
            icon={<UserIcon className="h-5 w-5" />}
          />
        </div>
      </nav>
    </>
  );
}

function DropdownLink({
  href,
  icon,
  label,
  onClick,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onClick}
      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#162040] transition-colors hover:bg-[#F2EFE9]"
    >
      <span className="text-[#4B5563]" aria-hidden="true">
        {icon}
      </span>
      <span>{label}</span>
    </Link>
  );
}

function MobileTab({
  href,
  label,
  active,
  icon,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[11px] font-medium transition-colors ${
        active
          ? "bg-[#F2EFE9] font-semibold text-[#162040]"
          : "text-[#667085] hover:text-[#162040]"
      }`}
    >
      <span aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </Link>
  );
}

export default Navbar;
