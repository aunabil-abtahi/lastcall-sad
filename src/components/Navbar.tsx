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
  Search,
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
  const { user, authenticated, unreadNotifications, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const handleNavSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = navSearch.trim();
    router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : "/");
  };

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
      {/* Slim Top Trust & Announcement Utility Bar */}
      <div className="hidden bg-[#0F1730] text-white/90 sm:block">
        <div className="mx-auto flex h-8 max-w-[1200px] items-center justify-between gap-4 px-4 text-[11px] font-medium sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 truncate">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span className="truncate">
              Bangladesh&apos;s Verified Time-Sensitive Marketplace · SSLCOMMERZ Protected · Admin-Vetted Ticket Custody
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-white/75 tabular-nums">
            <span>BST (UTC+06:00)</span>
            <Link href="/terms" className="underline decoration-white/30 underline-offset-2 hover:text-white">
              Policy
            </Link>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-[#E5E0D6] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Left: Brand + Desktop Nav */}
          <div className="flex min-w-0 items-center gap-5">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-[#162040]"
              aria-label="LastCall Marketplace Home"
            >
              <BrandMark size={34} />
              <div className="flex flex-col">
                <span className="font-display text-lg font-bold leading-none tracking-tight text-[#162040]">
                  LastCall
                </span>
                <span className="hidden text-[10px] font-medium tracking-wider text-[#646B7A] uppercase sm:block">
                  Bangladesh · Time-Sensitive Deals
                </span>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex">
              {desktopLinks.slice(0, 4).map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "font-semibold text-[#162040]"
                        : "text-[#4B5568] hover:bg-[#F2EFE9]/70 hover:text-[#162040]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2.5 bottom-0.5 h-0.5 rounded-full bg-[#162040]"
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
                      ? "font-semibold text-[#162040]"
                      : "text-[#4B5568] hover:bg-[#F2EFE9]/70 hover:text-[#162040]"
                  }`}
                >
                  Seller Studio
                  {isActive("/seller") && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0.5 h-0.5 rounded-full bg-[#162040]"
                    />
                  )}
                </Link>
              )}

              {authenticated && isAdmin && (
                <Link
                  href="/admin"
                  className={`relative whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    isActive("/admin")
                      ? "font-semibold text-[#162040]"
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

          {/* Center: Integrated Desktop Search Bar */}
          <form
            onSubmit={handleNavSearch}
            role="search"
            className="hidden max-w-xs flex-1 lg:flex xl:max-w-sm"
          >
            <div className="relative w-full">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#646B7A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search deals, routes, cities..."
                aria-label="Search marketplace deals"
                className="h-9 w-full rounded-full border border-[#E5E0D6] bg-[#FAF8F5] pr-3 pl-9 text-xs text-[#162040] placeholder:text-[#646B7A] focus:border-[#162040] focus:bg-white"
              />
            </div>
          </form>

          {/* Right: Live Clock, Notifications, Sell CTA & Auth */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <DhakaClockChip className="hidden xl:inline-flex" />

            {authenticated ? (
              <>
                <Link
                  href="/notifications"
                  aria-label={`Notifications (${unreadNotifications} unread)`}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E0D6] bg-white text-[#162040] transition-colors hover:bg-[#F2EFE9]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E6484D] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </Link>

                {canSell && (
                  <Link
                    href="/seller/listings/new"
                    className="hidden items-center gap-1.5 rounded-full bg-[#162040] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E2954] lg:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sell / List Deal</span>
                  </Link>
                )}

                {/* User Menu Dropdown */}
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D6] bg-white py-1 pr-2.5 pl-1 text-sm font-medium text-[#162040] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#162040] font-mono text-xs font-bold text-white">
                      {initials}
                    </span>
                    <span className="hidden max-w-[110px] truncate sm:inline">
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
                          label="For You Picks"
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
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#B9282E] transition-colors hover:bg-[#FDECEC] cursor-pointer"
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
                  className="hidden rounded-lg bg-[#162040] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E2954] sm:inline-flex"
                >
                  Join Free
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Responsive Mobile Bottom Navigation (< md): Warm Linen active pill + Deep Harbor Navy */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E0D6] bg-white/98 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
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
            label={authenticated && canSell ? "Sell" : "Rank"}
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
            label="Hub"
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
      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors ${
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
