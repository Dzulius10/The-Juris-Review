import { useState } from "react";
import { Crown, Menu, Plus, User, Users, X } from "lucide-react";
import { tjrLogoUrl } from "../assets/media";
import {
  AppNotification,
  NotificationPrefs,
  StudentProfile,
} from "../types/journal";
import { MemberAvatar } from "./MemberAvatar";
import { NotificationCenter } from "./NotificationCenter";

export type AppNavTab =
  | "issue"
  | "columns"
  | "archive"
  | "bookmarks"
  | "custom"
  | "flashcards"
  | "progress"
  | "ask"
  | "discussions"
  | "calls"
  | "channels"
  | "about"
  | "founder"
  | "users"
  | "account";

interface TopBarProps {
  activeTab: AppNavTab;
  isReading: boolean;
  profile: StudentProfile | null;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  notificationPrefs: NotificationPrefs;
  notificationOpenRequest?: number;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onOpenImport: () => void;
  onUpdateNotificationPrefs: (patch: Partial<NotificationPrefs>) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onDeleteNotification: (id: string) => void;
  onClearNotifications: () => void;
  onNavigateNotification: (item: AppNotification) => void;
}

export function TopBar({
  activeTab,
  isReading,
  profile,
  notifications,
  unreadNotificationsCount,
  notificationPrefs,
  notificationOpenRequest = 0,
  onSelectTab,
  onOpenAuth,
  onOpenImport,
  onUpdateNotificationPrefs,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onClearNotifications,
  onNavigateNotification,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppNavTab; label: string }> = [
    { id: "issue", label: "Current Issue" },
    { id: "columns", label: "Editorial Desks" },
    { id: "archive", label: "Archive" },
    { id: "bookmarks", label: "Saved" },
    { id: "custom", label: "My Readings" },
    { id: "flashcards", label: "Flashcards" },
    { id: "progress", label: "Progress" },
    { id: "ask", label: "Ask AI" },
    { id: "discussions", label: "Discussions" },
    { id: "calls", label: "Calls" },
    { id: "channels", label: "Channels" },
    { id: "about", label: "About" },
    ...(profile?.role === "founder" || profile?.role === "member"
      ? [
          {
            id: "founder" as AppNavTab,
            label: profile?.role === "founder" ? "Founder Desk" : "Member Desk",
          },
        ]
      : []),
  ];

  const firstName = profile?.displayName?.split(/\s+/)[0] || "Account";

  const handleSelect = (tab: AppNavTab) => {
    setMobileMenuOpen(false);
    onSelectTab(tab);
  };

  const handleAuth = (mode: "login" | "signup") => {
    setMobileMenuOpen(false);
    onOpenAuth(mode);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-800 bg-black/95 backdrop-blur-md print:hidden">
      <div className="max-w-[1400px] mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => handleSelect("issue")}
          className="flex items-center gap-2 font-display text-[15px] sm:text-xl font-semibold tracking-tight text-white whitespace-nowrap flex-1 xl:flex-initial min-w-0 cursor-pointer hover:opacity-85 active:scale-[0.98] transition-all min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          <img
            src={tjrLogoUrl}
            alt="The Juris Review official logo"
            referrerPolicy="no-referrer"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover shrink-0 border border-neutral-800"
          />
          <span className="truncate">The Juris Review</span>
        </button>

        {/* Desktop Primary Navigation */}
        <nav
          aria-label="Primary journal navigation"
          className="hidden xl:flex items-center gap-3 2xl:gap-4 text-xs 2xl:text-[13px] font-medium text-neutral-400"
        >
          {navItems.map((item) => {
            const isActive = !isReading && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  isActive
                    ? "text-white border-white"
                    : "border-transparent hover:text-white hover:border-neutral-700"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <NotificationCenter
            notifications={notifications}
            unreadCount={unreadNotificationsCount}
            prefs={notificationPrefs}
            externalOpenRequest={notificationOpenRequest}
            onUpdatePrefs={onUpdateNotificationPrefs}
            onMarkRead={onMarkNotificationRead}
            onMarkAllRead={onMarkAllNotificationsRead}
            onDelete={onDeleteNotification}
            onClearAll={onClearNotifications}
            onNavigate={(item) => {
              setMobileMenuOpen(false);
              onNavigateNotification(item);
            }}
          />

          {/* Founders-only App Users Directory Icon Button */}
          {profile?.role === "founder" && (
            <button
              type="button"
              onClick={() => handleSelect("users")}
              aria-label="Registered App Users"
              title="View everyone using The Juris Review (Live)"
              className={`min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full border transition-all active:scale-[0.97] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                !isReading && activeTab === "users"
                  ? "bg-white text-black border-white"
                  : "border-neutral-700 bg-black text-white hover:border-white"
              }`}
            >
              <Users className="w-4 h-4" />
            </button>
          )}

          {/* Signed-in Account Button */}
          {profile ? (
            <button
              type="button"
              onClick={() => handleSelect("account")}
              aria-label={`Manage account (${profile.displayName})`}
              className={`min-w-[38px] min-h-[38px] px-2 sm:px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                !isReading && activeTab === "account"
                  ? "bg-white text-black border-white"
                  : "border-neutral-700 bg-black text-white hover:border-white"
              }`}
            >
              {profile.avatarUrl ? (
                <MemberAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  sizeClass="w-5 h-5"
                  textSizeClass="text-[9px]"
                />
              ) : profile.role === "founder" ? (
                <Crown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline max-w-[100px] truncate">{firstName}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleAuth("login")}
                className="min-h-[38px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-full border border-neutral-700 bg-black text-white hover:border-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <User className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => handleAuth("signup")}
                className="min-h-[38px] px-3 sm:px-3.5 inline-flex items-center rounded-full bg-white text-black hover:opacity-85 text-xs font-medium transition-opacity whitespace-nowrap cursor-pointer"
              >
                <span>Sign Up</span>
              </button>
            </div>
          )}

          {/* Add Case / Note Button (Tablet & Desktop) */}
          <button
            type="button"
            onClick={onOpenImport}
            title="Paste or upload your own case, statute, or lecture note to study with TJR AI"
            className="hidden sm:inline-flex min-h-[38px] px-3.5 py-2 text-xs font-medium rounded-full border border-neutral-700 text-white hover:border-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add Case / Note</span>
          </button>

          {/* Phone & Tablet Navigation Drawer Toggle (44x44 touch target) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="xl:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border border-neutral-700 bg-black text-white hover:bg-neutral-900 active:scale-[0.96] transition-all cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" />
            ) : (
              <Menu className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive Tablet & Phone Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden border-t border-neutral-800 bg-black/98 backdrop-blur-md px-4 sm:px-6 py-4 space-y-3 max-h-[80vh] overflow-y-auto">
          <nav
            aria-label="Mobile and tablet navigation"
            className="grid grid-cols-2 sm:grid-cols-3 gap-2"
          >
            {navItems.map((item) => {
              const isActive = !isReading && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`min-h-[44px] px-3.5 py-2.5 text-xs font-medium rounded-xl border text-left cursor-pointer active:scale-[0.98] transition-all ${
                    isActive
                      ? "bg-white text-black border-white font-semibold"
                      : "bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {profile?.role === "founder" && (
              <button
                type="button"
                onClick={() => handleSelect("users")}
                className={`min-h-[44px] px-3.5 py-2.5 text-xs font-medium rounded-xl border text-left cursor-pointer active:scale-[0.98] transition-all inline-flex items-center gap-1.5 ${
                  !isReading && activeTab === "users"
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-white"
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>App Users</span>
              </button>
            )}
          </nav>

          <div className="flex flex-col sm:flex-row flex-wrap items-center gap-2 pt-2 border-t border-neutral-900 sm:hidden">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenImport();
              }}
              className="w-full min-h-[44px] py-2.5 px-4 text-xs font-medium rounded-full border border-neutral-700 text-white hover:border-white inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Case / Note to Study</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
