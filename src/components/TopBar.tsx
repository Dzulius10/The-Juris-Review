import { useEffect, useRef, useState } from "react";
import { ChevronDown, Crown, Menu, Plus, User, Users, X } from "lucide-react";
import { tjrLogoUrl } from "../assets/media";
import { StudentProfile } from "../types/journal";
import { MemberAvatar } from "./MemberAvatar";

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
  | "channels"
  | "about"
  | "founder"
  | "users"
  | "account";

interface TopBarProps {
  activeTab: AppNavTab;
  isReading: boolean;
  profile: StudentProfile | null;
  onSelectTab: (tab: AppNavTab) => void;
  onOpenAuth: (mode: "login" | "signup") => void;
  onOpenImport: () => void;
}

type DesktopDropdownKey = "study" | "explore" | null;

export function TopBar({
  activeTab,
  isReading,
  profile,
  onSelectTab,
  onOpenAuth,
  onOpenImport,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DesktopDropdownKey>(null);
  const navContainerRef = useRef<HTMLDivElement | null>(null);

  const primaryItems: Array<{ id: AppNavTab; label: string }> = [
    { id: "issue", label: "Current Issue" },
    { id: "columns", label: "Editorial Desks" },
    { id: "ask", label: "Ask AI" },
    { id: "discussions", label: "Discussions" },
  ];

  const studyItems: Array<{ id: AppNavTab; label: string; description: string }> = [
    { id: "bookmarks", label: "Saved Shelf", description: "Bookmarked, endorsed & queued essays" },
    { id: "custom", label: "My Readings", description: "Uploaded cases, statutes & outlines" },
    { id: "flashcards", label: "Flashcards", description: "Active-recall legal quiz decks" },
    { id: "progress", label: "Study Progress", description: "Reading streak & topic mastery" },
  ];

  const exploreItems: Array<{ id: AppNavTab; label: string; description: string }> = [
    { id: "archive", label: "Case & Essay Archive", description: "Browse all volumes by legal subject" },
    { id: "channels", label: "Channels", description: "Official WhatsApp, LinkedIn & feeds" },
    { id: "about", label: "About & Guide", description: "Masthead, mission & quick-start guide" },
  ];

  const isDeskMember = profile?.role === "founder" || profile?.role === "member";
  const isStudyActive =
    !isReading &&
    (activeTab === "bookmarks" ||
      activeTab === "custom" ||
      activeTab === "flashcards" ||
      activeTab === "progress");
  const isExploreActive =
    !isReading &&
    (activeTab === "archive" || activeTab === "channels" || activeTab === "about");

  const firstName = profile?.displayName?.split(/\s+/)[0] || "Account";

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        navContainerRef.current &&
        !navContainerRef.current.contains(event.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSelect = (tab: AppNavTab) => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
    onSelectTab(tab);
  };

  const handleAuth = (mode: "login" | "signup") => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
    onOpenAuth(mode);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-800 bg-black/95 backdrop-blur-md print:hidden">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => handleSelect("issue")}
          className="flex items-center gap-2.5 font-display text-[15px] sm:text-xl font-semibold tracking-tight text-white whitespace-nowrap flex-1 lg:flex-initial min-w-0 cursor-pointer hover:opacity-85 active:scale-[0.98] transition-all min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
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
          ref={navContainerRef}
          aria-label="Primary journal navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-6 text-[13px] font-medium text-neutral-400"
        >
          {primaryItems.map((item) => {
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

          {/* Study Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === "study" ? null : "study"))
              }
              aria-expanded={openDropdown === "study"}
              aria-haspopup="menu"
              className={`py-1.5 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                isStudyActive
                  ? "text-white border-white"
                  : "border-transparent hover:text-white hover:border-neutral-700"
              }`}
            >
              <span>Study</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  openDropdown === "study" ? "rotate-180" : ""
                }`}
              />
            </button>

            {openDropdown === "study" && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-neutral-800 bg-neutral-950 shadow-2xl p-1.5 space-y-0.5 z-40"
              >
                {studyItems.map((item) => {
                  const active = !isReading && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                        active
                          ? "bg-white text-black"
                          : "text-neutral-200 hover:bg-neutral-900 hover:text-white"
                      }`}
                    >
                      <p className="text-xs font-semibold leading-tight">
                        {item.label}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? "text-neutral-700" : "text-neutral-400"
                        }`}
                      >
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Explore Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === "explore" ? null : "explore"))
              }
              aria-expanded={openDropdown === "explore"}
              aria-haspopup="menu"
              className={`py-1.5 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                isExploreActive
                  ? "text-white border-white"
                  : "border-transparent hover:text-white hover:border-neutral-700"
              }`}
            >
              <span>Explore</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  openDropdown === "explore" ? "rotate-180" : ""
                }`}
              />
            </button>

            {openDropdown === "explore" && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-neutral-800 bg-neutral-950 shadow-2xl p-1.5 space-y-0.5 z-40"
              >
                {exploreItems.map((item) => {
                  const active = !isReading && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                        active
                          ? "bg-white text-black"
                          : "text-neutral-200 hover:bg-neutral-900 hover:text-white"
                      }`}
                    >
                      <p className="text-xs font-semibold leading-tight">
                        {item.label}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? "text-neutral-700" : "text-neutral-400"
                        }`}
                      >
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {isDeskMember && (
            <button
              type="button"
              onClick={() => handleSelect("founder")}
              className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                !isReading && activeTab === "founder"
                  ? "text-white border-white"
                  : "border-transparent hover:text-white hover:border-neutral-700"
              }`}
            >
              {profile?.role === "founder" ? "Founder Desk" : "Member Desk"}
            </button>
          )}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Founders-only App Users Directory Icon Button */}
          {profile?.role === "founder" && (
            <button
              type="button"
              onClick={() => handleSelect("users")}
              aria-label="Registered App Users"
              title="View everyone using The Juris Review"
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
            className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border border-neutral-700 bg-black text-white hover:bg-neutral-900 active:scale-[0.96] transition-all cursor-pointer shrink-0"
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
        <div className="lg:hidden border-t border-neutral-800 bg-black/98 backdrop-blur-md px-4 sm:px-6 py-4 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500 px-1">
              Journal
            </p>
            <nav
              aria-label="Journal sections"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {[
                { id: "issue" as AppNavTab, label: "Current Issue" },
                { id: "columns" as AppNavTab, label: "Editorial Desks" },
                { id: "archive" as AppNavTab, label: "Archive" },
              ].map((item) => {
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
            </nav>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500 px-1">
              Study &amp; AI
            </p>
            <nav
              aria-label="Study workspace sections"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {[
                { id: "ask" as AppNavTab, label: "Ask AI" },
                { id: "bookmarks" as AppNavTab, label: "Saved Shelf" },
                { id: "custom" as AppNavTab, label: "My Readings" },
                { id: "flashcards" as AppNavTab, label: "Flashcards" },
                { id: "progress" as AppNavTab, label: "Study Progress" },
              ].map((item) => {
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
            </nav>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500 px-1">
              Community
            </p>
            <nav
              aria-label="Community sections"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {[
                { id: "discussions" as AppNavTab, label: "Discussions" },
                { id: "channels" as AppNavTab, label: "Channels" },
                { id: "about" as AppNavTab, label: "About & Guide" },
                ...(isDeskMember
                  ? [
                      {
                        id: "founder" as AppNavTab,
                        label:
                          profile?.role === "founder"
                            ? "Founder Desk"
                            : "Member Desk",
                      },
                    ]
                  : []),
              ].map((item) => {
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
          </div>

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

