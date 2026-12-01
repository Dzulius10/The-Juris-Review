import { FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Camera,
  Check,
  Crown,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { tjrLogoUrl } from "../assets/media";
import { AccountRole, StudentProfile } from "../types/journal";
import { cropAvatarToDataUrl } from "../utils/avatarCrop";
import { MemberAvatar } from "./MemberAvatar";
import { SocialIconsBar } from "./SocialIconsBar";
import { AppNavTab } from "./TopBar";

interface AuthViewProps {
  profile: StudentProfile | null;
  emailVerified: boolean;
  authError: string | null;
  authNotice?: string | null;
  initialMode?: "login" | "signup";
  onBack: () => void;
  onSelectTab?: (tab: AppNavTab) => void;
  onOpenProgress: () => void;
  onOpenFounderDesk?: () => void;
  onCreateEmailAccount: (input: {
    displayName: string;
    email: string;
    password: string;
    lawLevel: string;
    country: string;
    requestedRole: AccountRole;
  }) => Promise<void>;
  onSignInEmail: (input: {
    email: string;
    password: string;
    requestedRole: AccountRole;
  }) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    lawLevel: string;
    country: string;
    dailyGoalMinutes: number;
    avatarUrl?: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAccount: (currentPassword: string) => Promise<void>;
}

const COUNTRY_OPTIONS = [
  "Nigeria",
  "Ghana",
  "Kenya",
  "South Africa",
  "United Kingdom",
  "United States",
  "Canada",
  "India",
  "Australia",
  "Other / Worldwide",
];

const LAW_LEVEL_OPTIONS = [
  "General Reader & Lifelong Learner",
  "Undergraduate Law / LL.B. (100L–200L)",
  "Undergraduate Law / LL.B. (300L–500L)",
  "Nigerian Law School (Bar Part I & II)",
  "J.D. Candidate (US / Canada)",
  "SQE / BPC / LPC (UK & Commonwealth)",
  "LL.M. / Postgraduate Legal Researcher",
  "Advocate / Barrister / Solicitor",
];

const DAILY_GOAL_PRESETS = [15, 30, 45, 60, 90];

const ROLE_OPTIONS: Array<{
  id: AccountRole;
  label: string;
  caption: string;
}> = [
  {
    id: "reader",
    label: "Reader",
    caption: "Open access for everyone",
  },
  {
    id: "member",
    label: "Member",
    caption: "Confirmed TJR Member Gmail required",
  },
  {
    id: "founder",
    label: "Founder",
    caption: "Confirmed Founder Gmail · unlocks Founder Desk",
  },
];

export function AuthView({
  profile,
  emailVerified,
  authError,
  authNotice = null,
  initialMode = "login",
  onBack,
  onSelectTab,
  onOpenProgress,
  onOpenFounderDesk,
  onCreateEmailAccount,
  onSignInEmail,
  onResetPassword,
  onResendVerification,
  onSaveProfile,
  onSignOut,
  onDeleteAccount,
}: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);

  useEffect(() => {
    setMode(initialMode);
    setLocalError(null);
    setNotice(null);
  }, [initialMode]);

  // Auth form fields
  const [selectedRole, setSelectedRole] = useState<AccountRole>("reader");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [signupCountry, setSignupCountry] = useState(COUNTRY_OPTIONS[0]);
  const [signupLawLevel, setSignupLawLevel] = useState(LAW_LEVEL_OPTIONS[0]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Profile editor fields (when logged in)
  const [editName, setEditName] = useState(profile?.displayName ?? "");
  const [editLevel, setEditLevel] = useState(
    profile?.lawLevel ?? LAW_LEVEL_OPTIONS[0]
  );
  const [editCountry, setEditCountry] = useState(
    profile?.country ?? COUNTRY_OPTIONS[0]
  );
  const [editGoal, setEditGoal] = useState(profile?.dailyGoalMinutes ?? 30);
  const [editAvatarUrl, setEditAvatarUrl] = useState(profile?.avatarUrl ?? "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedProfileNotice, setSavedProfileNotice] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Account deletion confirmation state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName);
      setEditLevel(profile.lawLevel);
      setEditCountry(profile.country || COUNTRY_OPTIONS[0]);
      setEditGoal(profile.dailyGoalMinutes);
      if (!uploadingAvatar) {
        setEditAvatarUrl(profile.avatarUrl ?? "");
      }
    }
  }, [profile, uploadingAvatar]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);

    if (!email.trim()) {
      setLocalError("Please enter your email address.");
      return;
    }
    if (password.length < 6) {
      setLocalError("Password must be at least 6 characters.");
      return;
    }

    if (mode === "signup") {
      if (!fullName.trim()) {
        setLocalError("Please enter your full name.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        await onCreateEmailAccount({
          displayName: fullName.trim(),
          email: email.trim(),
          password,
          lawLevel: signupLawLevel,
          country: signupCountry,
          requestedRole: selectedRole,
        });
      } else {
        await onSignInEmail({
          email: email.trim(),
          password,
          requestedRole: selectedRole,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      setLocalError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    setNotice(null);
    if (!email.trim()) {
      setLocalError("Enter your email address above first to reset your password.");
      return;
    }
    setSubmitting(true);
    try {
      await onResetPassword(email.trim());
      setNotice("Password reset link sent to your email address (check spam if not in inbox).");
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Unable to send password reset email."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadAvatar = async (file: File | undefined) => {
    if (!file || !profile) return;
    if (!file.type.startsWith("image/")) {
      setLocalError("Please select a PNG, JPG, or WebP picture.");
      return;
    }
    setLocalError(null);
    setNotice(null);
    setUploadingAvatar(true);
    try {
      const avatarDataUrl = await cropAvatarToDataUrl(file);
      setEditAvatarUrl(avatarDataUrl);
      await onSaveProfile({
        displayName: editName.trim() || profile.displayName,
        lawLevel: editLevel,
        country: editCountry,
        dailyGoalMinutes: editGoal,
        avatarUrl: avatarDataUrl,
      });
      setNotice("Profile picture updated and visible to all users.");
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Failed to upload profile picture."
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile) return;
    setLocalError(null);
    setNotice(null);
    setUploadingAvatar(true);
    try {
      setEditAvatarUrl("");
      await onSaveProfile({
        displayName: editName.trim() || profile.displayName,
        lawLevel: editLevel,
        country: editCountry,
        dailyGoalMinutes: editGoal,
        avatarUrl: "",
      });
      setNotice("Profile picture removed.");
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Failed to remove profile picture."
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setLocalError("Display name cannot be empty.");
      return;
    }
    setLocalError(null);
    setSavingProfile(true);
    try {
      await onSaveProfile({
        displayName: editName.trim(),
        lawLevel: editLevel,
        country: editCountry,
        dailyGoalMinutes: editGoal,
        avatarUrl: editAvatarUrl,
      });
      setSavedProfileNotice(true);
      setTimeout(() => setSavedProfileNotice(false), 2200);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (!deletePassword) {
      setDeleteError("Enter your current password to permanently delete your account.");
      return;
    }
    setDeletingAccount(true);
    try {
      await onDeleteAccount(deletePassword);
      setDeletePassword("");
      setDeleteOpen(false);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Could not delete account. Please verify your password and try again."
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const displayError = localError || authError;
  const displayNotice = notice || authNotice;

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Utility Bar */}
      <div className="border-b border-neutral-800 bg-neutral-950">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Back</span>
            </button>
            <span className="hidden sm:inline text-neutral-700">|</span>
            {!profile && (
              <img
                src={tjrLogoUrl}
                alt="The Juris Review emblem"
                className="w-7 h-7 rounded-full object-cover border border-neutral-800 shrink-0"
              />
            )}
            <span className="text-xs font-mono text-neutral-400 truncate">
              THE JURIS REVIEW · {profile ? "ACCOUNT" : "SIGN IN TO CONTINUE"}
            </span>
          </div>

          {profile && (
            <button
              type="button"
              onClick={onOpenProgress}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-700 text-xs font-medium text-white hover:bg-neutral-900 cursor-pointer shrink-0 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>View Progress</span>
            </button>
          )}
        </div>
      </div>

      <main className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {!profile ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Editorial Overview Column */}
            <section className="lg:col-span-5 space-y-5">
              <div className="flex items-center gap-3">
                <img
                  src={tjrLogoUrl}
                  alt="The Juris Review emblem"
                  className="w-12 h-12 rounded-sm object-cover border border-neutral-800 shrink-0"
                />
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                    The Juris Review
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                    Log In or Create Account
                  </h1>
                </div>
              </div>

              <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
                Sign in or create your free account to enter The Juris Review,
                unlock AI live voice &amp; legal research, join discussions, and
                sync your reading progress across phone, tablet, and laptop.
              </p>

              <div className="space-y-3 pt-2">
                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-start gap-3">
                  <Globe className="w-4 h-4 text-black dark:text-white shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    <p className="font-semibold text-black dark:text-white">
                      Built for Nigeria &amp; Worldwide Readers
                    </p>
                    <p className="mt-0.5">
                      Works reliably in any mobile or desktop browser—including
                      WhatsApp in-app links—with no regional locks or SMS fees.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-start gap-3">
                  <TrendingUp className="w-4 h-4 text-black dark:text-white shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    <p className="font-semibold text-black dark:text-white">
                      Progress &amp; Study Streaks
                    </p>
                    <p className="mt-0.5">
                      Daily study time, goal ring progress, and article
                      completion sync automatically across all your devices.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-start gap-3">
                  <BookOpen className="w-4 h-4 text-black dark:text-white shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    <p className="font-semibold text-black dark:text-white">
                      Notes &amp; Imported Course Texts
                    </p>
                    <p className="mt-0.5">
                      Access your highlighted passages and personal case packets
                      from phone, tablet, or laptop.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-black dark:text-white shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    <p className="font-semibold text-black dark:text-white">
                      Private to Your Account
                    </p>
                    <p className="mt-0.5">
                      Your reading profile and notes are strictly protected so
                      only you can read or modify them.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Login / Create Account Interactive Card */}
            <section className="lg:col-span-7 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 p-1 bg-neutral-100 dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setLocalError(null);
                    setNotice(null);
                  }}
                  className={`py-2.5 text-xs sm:text-sm font-semibold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === "login"
                      ? "bg-black text-white dark:bg-white dark:text-black shadow-xs"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setLocalError(null);
                    setNotice(null);
                  }}
                  className={`py-2.5 text-xs sm:text-sm font-semibold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === "signup"
                      ? "bg-black text-white dark:bg-white dark:text-black shadow-xs"
                      : "text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create Account</span>
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {/* Role Selection: Reader, Member, or Founder */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-black dark:text-white">
                    {mode === "signup"
                      ? "Account Role (Who are you joining as?)"
                      : "Sign In As (Reader, Member, or Founder)"}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {ROLE_OPTIONS.map((opt) => {
                      const active = selectedRole === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSelectedRole(opt.id);
                            setLocalError(null);
                          }}
                          className={`min-h-[68px] p-2.5 sm:p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                              : "bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-black dark:text-white hover:border-black dark:hover:border-white"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
                            {opt.id === "founder" ? (
                              <Crown className="w-3.5 h-3.5 shrink-0" />
                            ) : opt.id === "member" ? (
                              <Award className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{opt.label}</span>
                          </div>
                          <p
                            className={`mt-1 text-[11px] leading-snug ${
                              active
                                ? "opacity-80"
                                : "text-neutral-500 dark:text-neutral-400"
                            }`}
                          >
                            {opt.caption}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {(selectedRole === "member" || selectedRole === "founder") && (
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md px-3 py-2 space-y-1">
                      <p>
                        {selectedRole === "founder"
                          ? "Founder access verifies your Gmail against the approved TJR Founders list and opens your Founder Desk."
                          : "Member access verifies your Gmail against the Founders' confirmed TJR Members list."}
                      </p>
                      {mode === "login" && (
                        <p>
                          Don&apos;t have an account yet?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setMode("signup");
                              setLocalError(null);
                              setNotice(null);
                            }}
                            className="font-semibold text-black dark:text-white underline cursor-pointer"
                          >
                            Create Account
                          </button>{" "}
                          with your confirmed Gmail first.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {mode === "signup" && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-full-name"
                        className="block text-xs font-medium text-black dark:text-white"
                      >
                        Full Name
                      </label>
                      <input
                        id="auth-full-name"
                        type="text"
                        required
                        maxLength={80}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Amina Bello"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-country"
                          className="block text-xs font-medium text-black dark:text-white"
                        >
                          Country / Region
                        </label>
                        <select
                          id="auth-country"
                          value={signupCountry}
                          onChange={(e) => setSignupCountry(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                        >
                          {COUNTRY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-law-level"
                          className="block text-xs font-medium text-black dark:text-white"
                        >
                          Reader Profile / Track (Optional)
                        </label>
                        <select
                          id="auth-law-level"
                          value={signupLawLevel}
                          onChange={(e) => setSignupLawLevel(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                        >
                          {LAW_LEVEL_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-black dark:text-white"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-black dark:text-white"
                    >
                      Password
                    </label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => void handleForgotPassword()}
                        className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={
                        mode === "signup" ? "new-password" : "current-password"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {mode === "signup" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-medium text-black dark:text-white"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword((prev) => !prev)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {displayError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-black dark:text-white leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{displayError}</span>
                  </div>
                )}

                {displayNotice && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-black dark:text-white">
                    <Mail className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{displayNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-black text-white dark:bg-white dark:text-black font-semibold text-sm hover:opacity-85 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {mode === "signup"
                          ? "Creating Account..."
                          : "Logging In..."}
                      </span>
                    </>
                  ) : (
                    <span>
                      {mode === "signup" ? "Create Free Account" : "Log In"}
                    </span>
                  )}
                </button>
              </form>
            </section>
          </div>
        ) : (
          /* Logged-In Student Account Profile Panel */
          <div className="max-w-2xl mx-auto bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-4 min-w-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    void handleUploadAvatar(file);
                    e.target.value = "";
                  }}
                />
                <div className="relative shrink-0">
                  <MemberAvatar
                    name={profile.displayName}
                    avatarUrl={editAvatarUrl || profile.avatarUrl}
                    sizeClass="w-16 h-16"
                    textSizeClass="text-base"
                    inverted
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    title="Upload or change profile picture"
                    aria-label="Upload or change profile picture"
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-black text-white dark:bg-white dark:text-black border-2 border-white dark:border-black inline-flex items-center justify-center shadow-md hover:opacity-85 cursor-pointer disabled:opacity-60"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-semibold text-black dark:text-white truncate">
                      {profile.displayName}
                    </h1>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider font-semibold ${
                        profile.role === "founder"
                          ? "bg-black text-white dark:bg-white dark:text-black"
                          : profile.role === "member"
                            ? "border border-black dark:border-white text-black dark:text-white"
                            : "bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400"
                      }`}
                    >
                      {profile.role === "founder"
                        ? "Founder"
                        : profile.role === "member"
                          ? "TJR Member"
                          : "Reader"}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {profile.email}
                    {profile.country ? ` · ${profile.country}` : ""}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px]">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="font-medium text-black dark:text-white underline hover:opacity-80 cursor-pointer"
                    >
                      {editAvatarUrl ? "Change profile photo" : "Add profile photo"}
                    </button>
                    {editAvatarUrl && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => void handleRemoveAvatar()}
                        className="text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {profile.role === "founder" && onOpenFounderDesk && (
                  <button
                    type="button"
                    onClick={onOpenFounderDesk}
                    className="px-4 py-2 text-xs font-semibold rounded-full bg-black text-white dark:bg-white dark:text-black hover:opacity-85 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Founder Desk</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>

            {!emailVerified && (
              <div className="p-3.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-neutral-700 dark:text-neutral-300">
                  Optional: check your inbox ({profile.email}) to verify your
                  email for password recovery.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void onResendVerification().then(() =>
                      setNotice("Verification email sent!")
                    );
                  }}
                  className="font-semibold text-black dark:text-white underline shrink-0 cursor-pointer text-left"
                >
                  Resend verification email
                </button>
              </div>
            )}

            <form onSubmit={handleProfileSave} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-name"
                    className="block text-xs font-medium text-black dark:text-white"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    maxLength={80}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-country"
                    className="block text-xs font-medium text-black dark:text-white"
                  >
                    Country / Region
                  </label>
                  <select
                    id="profile-country"
                    value={editCountry}
                    onChange={(e) => setEditCountry(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    {!COUNTRY_OPTIONS.includes(editCountry) && (
                      <option value={editCountry}>{editCountry}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-level"
                  className="block text-xs font-medium text-black dark:text-white"
                >
                  Reader Profile / Track
                </label>
                <select
                  id="profile-level"
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                >
                  {LAW_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {!LAW_LEVEL_OPTIONS.includes(editLevel) && (
                    <option value={editLevel}>{editLevel}</option>
                  )}
                </select>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-black dark:text-white">
                  Daily Reading Target ({editGoal} minutes/day)
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {DAILY_GOAL_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setEditGoal(mins)}
                      className={`py-2 text-xs font-mono rounded-md border cursor-pointer tabular-nums transition-colors ${
                        editGoal === mins
                          ? "bg-black text-white border-black dark:bg-white dark:text-black dark:border-white"
                          : "bg-white dark:bg-black border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs text-black dark:text-white bg-neutral-100 dark:bg-neutral-900"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              {notice && (
                <div className="p-3 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs text-black dark:text-white bg-neutral-50 dark:bg-neutral-950">
                  {notice}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onOpenProgress}
                  className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Go to Progress Dashboard</span>
                </button>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 text-xs font-medium rounded-full bg-black text-white dark:bg-white dark:text-black hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingProfile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : savedProfileNotice ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : null}
                  <span>{savedProfileNotice ? "Saved" : "Save Account Profile"}</span>
                </button>
              </div>
            </form>

            {/* Account Deletion Section */}
            <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-black dark:text-white">
                    Delete Account
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Permanently erase your login account, study streaks, margin
                    notes, personal readings, and saved AI chats.
                  </p>
                </div>
                {!deleteOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(true);
                      setDeleteError(null);
                      setDeletePassword("");
                    }}
                    className="px-4 py-2 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white hover:border-black dark:hover:border-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete My Account</span>
                  </button>
                )}
              </div>

              {deleteOpen && (
                <form
                  onSubmit={handleConfirmDeleteAccount}
                  className="p-4 rounded-lg border border-black dark:border-white bg-neutral-50 dark:bg-neutral-950 space-y-3"
                >
                  <p className="text-xs text-black dark:text-white font-medium leading-relaxed">
                    This action cannot be undone. Enter your current password to
                    permanently delete <strong>{profile.email}</strong>.
                  </p>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter your current password"
                    aria-label="Current password to confirm account deletion"
                    className="w-full px-3.5 py-2 text-sm bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-md text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                  />

                  {deleteError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 p-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-xs text-black dark:text-white"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{deleteError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteOpen(false);
                        setDeleteError(null);
                        setDeletePassword("");
                      }}
                      className="px-4 py-1.5 text-xs font-medium rounded-full border border-neutral-300 dark:border-neutral-700 text-black dark:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={deletingAccount}
                      className="px-4 py-1.5 text-xs font-semibold rounded-full bg-black text-white dark:bg-white dark:text-black hover:opacity-85 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {deletingAccount ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Deleting Account...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Permanently Delete Account</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Publication Info, Credits & Quick Links (Personal Info & About Panel) */}
        <section
          aria-label="About The Juris Review"
          className="mt-8 border border-neutral-800 rounded-xl p-6 sm:p-8 bg-neutral-950 space-y-6"
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-3.5">
              <img
                src={tjrLogoUrl}
                alt="The Juris Review official logo"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-sm object-cover border border-neutral-800 shrink-0"
              />
              <div>
                <p className="font-display text-base font-semibold text-white">
                  The Juris Review · Legal Writing &amp; Review
                </p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Where the conversation becomes literature · An annex of The
                  Learned Conversation
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 text-xs text-neutral-400">
              <SocialIconsBar compact />
              <a
                href="mailto:thejurisreview@gmail.com"
                className="hover:text-white underline-offset-4 hover:underline"
              >
                thejurisreview@gmail.com
              </a>
            </div>
          </div>

          {profile && onSelectTab && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {(
                [
                  { id: "issue", label: "Current Issue" },
                  { id: "archive", label: "Case Archive" },
                  { id: "flashcards", label: "Flashcards" },
                  { id: "progress", label: "Progress" },
                  { id: "ask", label: "Ask AI" },
                  { id: "discussions", label: "Discussions" },
                  ...(profile.role === "founder"
                    ? [
                        { id: "founder" as AppNavTab, label: "Founder Desk" },
                        { id: "users" as AppNavTab, label: "App Users" },
                      ]
                    : []),
                ] as Array<{ id: AppNavTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className="px-3 py-1.5 rounded-full border border-neutral-800 bg-black text-xs text-neutral-300 hover:border-white hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <div className="pt-5 border-t border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-400">
            <div>
              <span className="font-semibold text-white">Founders:</span>{" "}
              <span>
                The Learned Conversation &amp; The Juris Review Editorial
                Collective
              </span>
            </div>
            <div>
              <span className="font-semibold text-white">Programmer:</span>{" "}
              <span>Temidayo Ayomide Odunayo</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
