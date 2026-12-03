import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Crown,
  Flag,
  Globe,
  Loader2,
  MessageSquare,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  liftUserSuspension,
  subscribeAllUserModerations,
  subscribeAllUsersForFounder,
  subscribeRoleGrants,
  upsertRoleGrant,
} from "../firebase";
import {
  AppUserDirectoryEntry,
  RoleGrantEntry,
  StudentProfile,
  UserModerationStatus,
} from "../types/journal";
import { formatLastSeenLabel, isUserCurrentlyOnline } from "../utils/presence";
import { MemberAvatar } from "./MemberAvatar";
import { InspectableMemberProfile, MemberProfileModal } from "./MemberProfileModal";
import { AppNavTab } from "./TopBar";

interface FounderUsersViewProps {
  profile: StudentProfile;
  onBack: () => void;
  onSelectTab: (tab: AppNavTab) => void;
  onStartPrivateChat?: (target: AppUserDirectoryEntry) => Promise<void> | void;
}

export function FounderUsersView({
  profile,
  onBack,
  onSelectTab,
  onStartPrivateChat,
}: FounderUsersViewProps) {
  const [users, setUsers] = useState<AppUserDirectoryEntry[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>("Syncing...");
  const [roleFilter, setRoleFilter] = useState<
    "all" | "online" | "founder" | "member" | "reader"
  >("all");
  const [search, setSearch] = useState("");
  const [grants, setGrants] = useState<RoleGrantEntry[]>([]);
  const [moderations, setModerations] = useState<
    Record<string, UserModerationStatus>
  >({});
  const [liftingUid, setLiftingUid] = useState<string | null>(null);
  const [confirmingUid, setConfirmingUid] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [inspectedUser, setInspectedUser] =
    useState<InspectableMemberProfile | null>(null);

  useEffect(() => {
    if (profile.role !== "founder") {
      setUsers([]);
      setGrants([]);
      setModerations({});
      setLoadingUsers(false);
      return;
    }
    const unsubUsers = subscribeAllUsersForFounder(
      (rows) => {
        setUsers(rows);
        setLoadingUsers(false);
        setUsersError(null);
        setNowTick(Date.now());
        setLastUpdatedLabel(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      },
      (err) => {
        setUsersError(err.message);
        setLoadingUsers(false);
      }
    );
    const unsubGrants = subscribeRoleGrants(
      (rows) => setGrants(rows),
      () => {}
    );
    const unsubModerations = subscribeAllUserModerations(
      (records) => setModerations(records),
      () => {}
    );
    const tick = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => {
      unsubUsers();
      unsubGrants();
      unsubModerations();
      clearInterval(tick);
    };
  }, [profile.role]);

  const onlineCount = useMemo(
    () =>
      users.filter((u) =>
        isUserCurrentlyOnline(u.isOnline, u.lastSeenAtMs, nowTick)
      ).length,
    [users, nowTick]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === "online") {
        if (!isUserCurrentlyOnline(u.isOnline, u.lastSeenAtMs, nowTick)) {
          return false;
        }
      } else if (roleFilter !== "all" && u.role !== roleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.lawLevel.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search, nowTick]);

  const handleConfirmMember = async (usr: AppUserDirectoryEntry) => {
    if (!usr.email) return;
    setConfirmingUid(usr.uid);
    setNotice(null);
    try {
      await upsertRoleGrant({
        email: usr.email,
        role: "member",
        label: usr.displayName,
        addedByUid: profile.uid,
        addedByEmail: profile.email,
      });
      setNotice(
        `Confirmed ${usr.displayName} (${usr.email}) as a Member. They now have access to the Members & Founders Chamber.`
      );
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : "Could not confirm Member role."
      );
    } finally {
      setConfirmingUid(null);
    }
  };

  const handleLiftSuspension = async (usr: AppUserDirectoryEntry) => {
    setLiftingUid(usr.uid);
    setNotice(null);
    try {
      await liftUserSuspension(usr.uid);
      setNotice(
        `Lifted the 8-hour restriction and cleared weekly report flags for ${usr.displayName}.`
      );
    } catch (err) {
      setUsersError(
        err instanceof Error
          ? err.message
          : "Could not lift account restriction."
      );
    } finally {
      setLiftingUid(null);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="border-b border-neutral-800 bg-black/95 sticky top-14 sm:top-16 z-20">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Front Page</span>
            </button>
            <span className="text-neutral-700">/</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white truncate">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>App Users Directory</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab("founder")}
              className="px-3.5 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:border-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Founder Desk</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("discussions")}
              className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Discussions</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Live Header Summary */}
        <section className="p-6 rounded-2xl border border-neutral-800 bg-neutral-950 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-neutral-700 bg-black text-[11px] font-mono uppercase tracking-wider text-neutral-200">
              <Users className="w-3.5 h-3.5" />
              <span>Live App Roster · Real-Time Updates</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Registered App Users ({users.length})
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              Every person who joins The Juris Review appears here immediately
              as they sign up, showing live online presence, last active time,
              role tier, academic track, and quick private messaging or Member
              confirmation.
            </p>
            <p className="text-[11px] font-mono text-neutral-500">
              Last live sync: {lastUpdatedLabel}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="p-3.5 rounded-xl border border-neutral-800 bg-black text-center min-w-[96px]">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                {users.length}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Total Users</p>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-800 bg-black text-center min-w-[96px]">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                {onlineCount}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Online Now</p>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-800 bg-black text-center min-w-[96px]">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                {users.filter((u) => u.role === "member").length}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Members</p>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-800 bg-black text-center min-w-[96px]">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">
                {users.filter((u) => u.role === "founder").length}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Founders</p>
            </div>
          </div>
        </section>

        {/* Filters & Search */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `All (${users.length})` },
                { id: "online", label: `Online (${onlineCount})` },
                {
                  id: "founder",
                  label: `Founders (${users.filter((u) => u.role === "founder").length})`,
                },
                {
                  id: "member",
                  label: `Members (${users.filter((u) => u.role === "member").length})`,
                },
                {
                  id: "reader",
                  label: `Readers (${users.filter((u) => u.role === "reader").length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer whitespace-nowrap tabular-nums transition-colors ${
                  roleFilter === tab.id
                    ? "bg-white text-black border-white font-semibold"
                    : "border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-600"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, Gmail, track, country..."
              aria-label="Search registered app users"
              className="w-full pl-9 pr-4 py-2 text-xs bg-neutral-950 border border-neutral-800 rounded-full text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
            />
          </div>
        </section>

        {notice && (
          <div className="p-3.5 rounded-xl border border-neutral-700 bg-neutral-950 text-xs text-white flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-neutral-400 hover:text-white underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {usersError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-neutral-700 bg-neutral-950 text-xs text-white flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{usersError}</span>
          </div>
        )}

        {loadingUsers ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-neutral-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Connecting to live user roster...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-neutral-800 rounded-2xl space-y-2 bg-neutral-950">
            <Users className="w-6 h-6 mx-auto text-neutral-500" />
            <p className="text-sm font-medium text-white">
              {users.length === 0
                ? "No registered user accounts recorded yet."
                : "No users match this filter."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredUsers.map((usr) => {
              const online = isUserCurrentlyOnline(
                usr.isOnline,
                usr.lastSeenAtMs,
                nowTick
              );
              const presenceText = formatLastSeenLabel(
                usr.isOnline,
                usr.lastSeenAtMs,
                nowTick
              );
              const studyMins = Math.round(usr.totalStudySeconds / 60);
              const studyLabel =
                studyMins >= 60
                  ? `${Math.floor(studyMins / 60)}h ${studyMins % 60}m`
                  : `${studyMins}m`;
              const isSelf = usr.uid === profile.uid;
              const alreadyConfirmed = grants.some(
                (g) => g.email.toLowerCase() === usr.email.toLowerCase()
              );
              const mod = moderations[usr.uid];
              const isRestricted = Boolean(mod && mod.suspendedUntilMs > nowTick);
              const weeklyReports = mod?.weeklyReportCount ?? 0;

              return (
                <article
                  key={usr.uid}
                  className="p-4 rounded-2xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between gap-4 hover:border-neutral-600 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setInspectedUser({
                          uid: usr.uid,
                          displayName: usr.displayName,
                          email: usr.email,
                          lawLevel: usr.lawLevel,
                          country: usr.country,
                          role: usr.role,
                          avatarUrl: usr.avatarUrl,
                          isOnline: usr.isOnline,
                          lastSeenAtMs: usr.lastSeenAtMs,
                          studyMinutes: Math.max(
                            0,
                            Math.round((usr.totalStudySeconds || 0) / 60)
                          ),
                          joinedLabel: usr.createdAtLabel,
                        })
                      }
                      title={`View ${usr.displayName}'s profile`}
                      className="shrink-0 rounded-full cursor-pointer hover:opacity-85 transition-opacity"
                    >
                      <MemberAvatar
                        name={usr.displayName}
                        avatarUrl={usr.avatarUrl}
                        size="md"
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedUser({
                              uid: usr.uid,
                              displayName: usr.displayName,
                              email: usr.email,
                              lawLevel: usr.lawLevel,
                              country: usr.country,
                              role: usr.role,
                              avatarUrl: usr.avatarUrl,
                              isOnline: usr.isOnline,
                              lastSeenAtMs: usr.lastSeenAtMs,
                              studyMinutes: Math.max(
                                0,
                                Math.round((usr.totalStudySeconds || 0) / 60)
                              ),
                              joinedLabel: usr.createdAtLabel,
                            })
                          }
                          className="text-sm font-semibold text-white hover:underline truncate cursor-pointer text-left"
                        >
                          {usr.displayName}
                          {isSelf ? " (You)" : ""}
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold shrink-0 ${
                            usr.role === "founder"
                              ? "bg-white text-black"
                              : usr.role === "member"
                                ? "border border-white text-white"
                                : "border border-neutral-700 text-neutral-400"
                          }`}
                        >
                          {usr.role}
                        </span>
                      </div>

                      <p className="text-[11px] font-mono text-neutral-300 truncate">
                        {usr.email || "No email"}
                      </p>
                      <p className="text-xs text-neutral-400 truncate">
                        {usr.lawLevel}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono pt-1 tabular-nums">
                        <span
                          className={
                            online ? "text-white font-semibold" : "text-neutral-500"
                          }
                        >
                          {presenceText}
                        </span>
                        <span className="text-neutral-700">·</span>
                        <span className="inline-flex items-center gap-1 text-neutral-400">
                          <Globe className="w-3 h-3" />
                          {usr.country}
                        </span>
                        <span className="text-neutral-700">·</span>
                        <span className="inline-flex items-center gap-1 text-neutral-400">
                          <Clock className="w-3 h-3" />
                          {studyLabel}
                        </span>
                      </div>

                      {(weeklyReports > 0 || isRestricted) && (
                        <div className="pt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                          {isRestricted && (
                            <span className="px-2 py-0.5 rounded-full bg-white text-black font-semibold inline-flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Restricted · 8h Hold</span>
                            </span>
                          )}
                          {weeklyReports > 0 && (
                            <span className="px-2 py-0.5 rounded-full border border-neutral-700 bg-black text-neutral-300 inline-flex items-center gap-1">
                              <Flag className="w-2.5 h-2.5" />
                              <span>{weeklyReports} report{weeklyReports === 1 ? "" : "s"}/7d</span>
                            </span>
                          )}
                        </div>
                      )}
                      {isRestricted && mod?.appealNote && (
                        <p className="text-[11px] text-neutral-300 bg-black border border-neutral-800 rounded-lg px-2.5 py-1.5 line-clamp-2 mt-1">
                          Appeal: “{mod.appealNote}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-800/80 text-[11px]">
                    <span className="text-neutral-500 font-mono">
                      Joined {usr.createdAtLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSelf && isRestricted && (
                        <button
                          type="button"
                          disabled={liftingUid === usr.uid}
                          onClick={() => void handleLiftSuspension(usr)}
                          className="px-3 py-1 rounded-full border border-white text-white hover:bg-white hover:text-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
                        >
                          {liftingUid === usr.uid ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          <span>Lift Hold</span>
                        </button>
                      )}
                      {!isSelf &&
                        usr.role === "reader" &&
                        usr.email &&
                        !alreadyConfirmed && (
                          <button
                            type="button"
                            disabled={confirmingUid === usr.uid}
                            onClick={() => void handleConfirmMember(usr)}
                            className="px-3 py-1 rounded-full border border-neutral-700 text-white hover:border-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {confirmingUid === usr.uid ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <UserCheck className="w-3 h-3" />
                            )}
                            <span>Confirm Member</span>
                          </button>
                        )}
                      {!isSelf && onStartPrivateChat && (
                        <button
                          type="button"
                          onClick={() => void onStartPrivateChat(usr)}
                          className="px-3 py-1 rounded-full bg-white text-black font-semibold hover:opacity-85 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>Message</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <MemberProfileModal
        member={inspectedUser}
        currentUid={profile.uid}
        nowTick={nowTick}
        onClose={() => setInspectedUser(null)}
        onMessagePrivately={
          onStartPrivateChat
            ? (target) => {
                const match = users.find((u) => u.uid === target.uid);
                if (match) {
                  setInspectedUser(null);
                  void onStartPrivateChat(match);
                }
              }
            : undefined
        }
      />
    </div>
  );
}
