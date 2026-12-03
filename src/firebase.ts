import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import {
  AccountRole,
  AiChatSession,
  AppUserDirectoryEntry,
  ArticleMediaItem,
  ChamberRoomThread,
  ChamberUpdateItem,
  ChatMessage,
  DiscussionAttachment,
  DiscussionAttachmentContactMeta,
  DiscussionAttachmentEssayMeta,
  DiscussionAttachmentPollMeta,
  DiscussionAttachmentScheduledCallMeta,
  DiscussionCategory,
  DiscussionMessage,
  DiscussionPinnedMessage,
  DiscussionReplyPreview,
  DiscussionReplyStance,
  DiscussionThread,
  EditorialColumn,
  EditorialReactionType,
  EssayReactionCounts,
  EssaySubmission,
  Flashcard,
  FounderNotice,
  JournalArticle,
  LegalSubject,
  MarginNote,
  MemberDirectoryEntry,
  PrivateDiscussionParticipant,
  PrivateDiscussionThread,
  ReaderFontSize,
  ReaderTheme,
  ReportReason,
  RoleGrantEntry,
  StudentProfile,
  UserModerationStatus,
  UserReportEntry,
} from "./types/journal";
import {
  buildCustomArticle,
  buildPublishedArticle,
  flattenArticleText,
  parseRawBodyToSections,
} from "./utils/articleText";
import {
  executeFirestoreWriteWithSync,
  PendingSyncEntry,
  registerSyncRuntimeHandlers,
} from "./services/backgroundSync";

export const BOOTSTRAP_FOUNDER_EMAILS = new Set([
  "ayomidetemidayo625@gmail.com",
  "ayobamitemidayo311@gmail.com",
  "thejurisreview@gmail.com",
]);

export async function emailToGrantId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function resolveAutomaticUserRole(
  user: User
): Promise<{ role: AccountRole; roleGrantId?: string }> {
  const emailLower = (user.email || "").trim().toLowerCase();
  if (!emailLower) {
    return { role: "reader" };
  }

  if (BOOTSTRAP_FOUNDER_EMAILS.has(emailLower)) {
    return { role: "founder" };
  }

  try {
    const grantId = await emailToGrantId(emailLower);
    const grantRef = doc(db, "roleGrants", grantId);
    await user.getIdToken();
    const grantSnap = await getDoc(grantRef);
    if (grantSnap.exists()) {
      const grantData = grantSnap.data() as Record<string, unknown>;
      if (grantData.role === "founder") {
        return { role: "founder", roleGrantId: grantId };
      }
      if (grantData.role === "member") {
        return { role: "member", roleGrantId: grantId };
      }
    }
  } catch {
    // Default safely to reader when no role grant exists or lookup is offline
  }

  return { role: "reader" };
}

export async function verifyUserRoleAccess(
  user: User,
  requestedRole: AccountRole
): Promise<{ role: AccountRole; roleGrantId?: string }> {
  const autoResolved = await resolveAutomaticUserRole(user);
  if (requestedRole === "reader") {
    return { role: autoResolved.role, roleGrantId: autoResolved.roleGrantId };
  }
  return autoResolved;
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "publishedArticles", "connection_probe"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export interface RemoteUserSnapshot {
  profile: StudentProfile;
  bookmarkedIds: string[];
  endorsedIds: string[];
  queuedIds: string[];
  readingProgress: Record<string, number>;
  studySecondsByDate: Record<string, number>;
  totalStudySeconds: number;
  theme: ReaderTheme;
  fontSize: ReaderFontSize;
}

export interface LocalSeedState {
  bookmarkedIds: string[];
  endorsedIds: string[];
  queuedIds?: string[];
  readingProgress: Record<string, number>;
  studySecondsByDate: Record<string, number>;
  totalStudySeconds: number;
  theme: ReaderTheme;
  fontSize: ReaderFontSize;
}


export async function createAccountWithEmail(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<User> {
  const credential = await createUserWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password
  );
  if (input.displayName.trim()) {
    try {
      await updateProfile(credential.user, {
        displayName: input.displayName.trim().slice(0, 80),
      });
    } catch {
      // Display name is also saved in Firestore profile below
    }
  }
  // Best-effort verification email
  void sendEmailVerification(credential.user).catch(() => {});
  return credential.user;
}

export async function signInWithEmail(input: {
  email: string;
  password: string;
}): Promise<User> {
  const credential = await signInWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password
  );
  return credential.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function sendVerificationToCurrentUser(): Promise<void> {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function clampString(val: string, fallback: string, maxLen: number): string {
  const trimmed = (val || fallback).trim();
  if (!trimmed) return fallback.slice(0, maxLen);
  return trimmed.slice(0, maxLen);
}

function mergeProgressMaps(
  remoteMap: Record<string, number>,
  localMap: Record<string, number>
): Record<string, number> {
  const merged: Record<string, number> = { ...remoteMap };
  for (const [k, v] of Object.entries(localMap)) {
    const clean = Math.max(0, Math.min(100, Math.round(v)));
    merged[k] = Math.max(merged[k] ?? 0, clean);
  }
  const entries = Object.entries(merged).slice(0, 300);
  return Object.fromEntries(entries);
}

function mergeStudySecondsMaps(
  remoteMap: Record<string, number>,
  localMap: Record<string, number>
): Record<string, number> {
  const merged: Record<string, number> = { ...remoteMap };
  for (const [dateKey, secs] of Object.entries(localMap)) {
    const clean = Math.max(0, Math.round(secs));
    merged[dateKey] = Math.max(merged[dateKey] ?? 0, clean);
  }
  const sortedKeys = Object.keys(merged).sort().slice(-400);
  const bounded: Record<string, number> = {};
  for (const k of sortedKeys) {
    bounded[k] = merged[k];
  }
  return bounded;
}

export async function loadOrCreateUserAccount(
  user: User,
  localSeed: LocalSeedState,
  authOverrides?: {
    displayName?: string;
    lawLevel?: string;
    country?: string;
    requestedRole?: AccountRole;
  } | null
): Promise<RemoteUserSnapshot> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const emailLower = (user.email ?? "").trim().toLowerCase();

  try {
    await user.getIdToken();
  } catch {
    // Proceed cleanly if token refresh is offline
  }

  const resolvedVerification = await resolveAutomaticUserRole(user);
  const verifiedRole: AccountRole = resolvedVerification.role;
  const verifiedGrantId: string | undefined = resolvedVerification.roleGrantId;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const resolvedRole: AccountRole =
        verifiedRole ??
        (BOOTSTRAP_FOUNDER_EMAILS.has(emailLower) ? "founder" : "reader");

      const displayName = clampString(
        authOverrides?.displayName ??
          user.displayName ??
          user.email?.split("@")[0] ??
          "Law Student",
        "Law Student",
        80
      );
      const email = clampString(
        user.email ?? `${user.uid}@student.tjr`,
        `${user.uid}@student.tjr`,
        160
      );
      const lawLevel = clampString(
        authOverrides?.lawLevel ?? "Undergraduate Law / LL.B. (100L–200L)",
        "Undergraduate Law / LL.B. (100L–200L)",
        60
      );
      const country = clampString(
        authOverrides?.country ?? "Nigeria",
        "Nigeria",
        60
      );
      const bookmarkedIds = Array.from(new Set(localSeed.bookmarkedIds)).slice(0, 200);
      const endorsedIds = Array.from(new Set(localSeed.endorsedIds)).slice(0, 200);
      const queuedIds = Array.from(new Set(localSeed.queuedIds ?? [])).slice(0, 200);
      const readingProgress = mergeProgressMaps({}, localSeed.readingProgress);
      const studySecondsByDate = mergeStudySecondsMaps({}, localSeed.studySecondsByDate);
      const totalStudySeconds = Math.max(
        0,
        Math.round(
          Object.values(studySecondsByDate).reduce((acc, s) => acc + s, 0) ||
            localSeed.totalStudySeconds
        )
      );

      const createPayload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        lawLevel,
        country,
        role: resolvedRole,
        dailyGoalMinutes: 30,
        bookmarkedIds,
        endorsedIds,
        queuedIds,
        readingProgress,
        studySecondsByDate,
        totalStudySeconds,
        theme: localSeed.theme,
        fontSize: localSeed.fontSize,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (verifiedGrantId) {
        createPayload.roleGrantId = verifiedGrantId;
      }

      await setDoc(ref, createPayload);
      await syncMemberDirectoryEntry({
        uid: user.uid,
        displayName,
        lawLevel,
        country,
        role: resolvedRole,
      });

      return {
        profile: {
          uid: user.uid,
          displayName,
          email,
          lawLevel,
          country,
          role: resolvedRole,
          roleGrantId: verifiedGrantId,
          avatarUrl: undefined,
          dailyGoalMinutes: 30,
          isNewAccount: true,
        },
        bookmarkedIds,
        endorsedIds,
        queuedIds,
        readingProgress,
        studySecondsByDate,
        totalStudySeconds,
        theme: localSeed.theme,
        fontSize: localSeed.fontSize,
      };
    }

    const data = snap.data() as Record<string, unknown>;
    const storedRole: AccountRole =
      data.role === "founder"
        ? "founder"
        : data.role === "member"
          ? "member"
          : "reader";

    let resolvedRole: AccountRole = verifiedRole ?? storedRole;
    if (BOOTSTRAP_FOUNDER_EMAILS.has(emailLower)) {
      resolvedRole = "founder";
    }
    const resolvedGrantId =
      resolvedRole === "reader" ? undefined : verifiedGrantId;

    const remoteBookmarks = Array.isArray(data.bookmarkedIds)
      ? (data.bookmarkedIds as unknown[])
          .filter((x): x is string => typeof x === "string" && x.length > 0)
          .slice(0, 200)
      : [];
    const remoteEndorsed = Array.isArray(data.endorsedIds)
      ? (data.endorsedIds as unknown[])
          .filter((x): x is string => typeof x === "string" && x.length > 0)
          .slice(0, 200)
      : [];
    const remoteQueued = Array.isArray(data.queuedIds)
      ? (data.queuedIds as unknown[])
          .filter((x): x is string => typeof x === "string" && x.length > 0)
          .slice(0, 200)
      : [];
    const remoteProgress =
      (data.readingProgress as Record<string, number> | undefined) ?? {};
    const remoteStudyByDate =
      (data.studySecondsByDate as Record<string, number> | undefined) ?? {};

    const mergedBookmarks = Array.from(
      new Set([...remoteBookmarks, ...localSeed.bookmarkedIds])
    ).slice(0, 200);
    const mergedEndorsed = Array.from(
      new Set([...remoteEndorsed, ...localSeed.endorsedIds])
    ).slice(0, 200);
    const mergedQueued = Array.from(
      new Set([...remoteQueued, ...(localSeed.queuedIds ?? [])])
    ).slice(0, 200);
    const mergedProgress = mergeProgressMaps(
      remoteProgress,
      localSeed.readingProgress
    );
    const mergedStudyByDate = mergeStudySecondsMaps(
      remoteStudyByDate,
      localSeed.studySecondsByDate
    );
    const storedStudySeconds =
      typeof data.totalStudySeconds === "number" && Number.isFinite(data.totalStudySeconds)
        ? Math.max(0, Math.round(data.totalStudySeconds))
        : 0;
    const computedStudySeconds = Math.max(
      0,
      Math.round(Object.values(mergedStudyByDate).reduce((acc, s) => acc + s, 0))
    );
    const totalStudySeconds = Math.min(
      100000000,
      Math.max(storedStudySeconds, computedStudySeconds)
    );

    const avatarUrl =
      typeof data.avatarUrl === "string" && sanitizeAvatarUrl(data.avatarUrl)
        ? sanitizeAvatarUrl(data.avatarUrl)
        : undefined;

    const cleanCountry = clampString(
      typeof data.country === "string" && data.country.trim()
        ? data.country
        : authOverrides?.country ?? "Worldwide",
      "Worldwide",
      60
    );

    const blockedUids = Array.isArray(data.blockedUids)
      ? (data.blockedUids as unknown[])
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .slice(0, 200)
      : [];

    const profile: StudentProfile = {
      uid: user.uid,
      displayName: clampString(
        String(data.displayName ?? user.displayName ?? "Law Student"),
        "Law Student",
        80
      ),
      email: clampString(String(data.email ?? user.email ?? ""), "student@tjr", 160),
      lawLevel: clampString(
        String(data.lawLevel ?? "Undergraduate Law / LL.B. (100L–200L)"),
        "Undergraduate Law / LL.B. (100L–200L)",
        60
      ),
      country: cleanCountry,
      role: resolvedRole,
      roleGrantId: resolvedGrantId,
      avatarUrl,
      dailyGoalMinutes:
        typeof data.dailyGoalMinutes === "number" &&
        Number.isFinite(data.dailyGoalMinutes)
          ? Math.max(5, Math.min(480, Math.round(data.dailyGoalMinutes)))
          : 30,
      blockedUids,
      isNewAccount: false,
    };

    const theme =
      data.theme === "dark" || data.theme === "white" || data.theme === "paper"
        ? data.theme
        : localSeed.theme;
    const fontSize =
      data.fontSize === "sm" || data.fontSize === "md" || data.fontSize === "lg"
        ? data.fontSize
        : localSeed.fontSize;

    const roleChanged =
      resolvedRole !== storedRole ||
      (resolvedGrantId ?? "") !== (typeof data.roleGrantId === "string" ? data.roleGrantId : "");

    const allowedUserKeys = new Set([
      "uid",
      "displayName",
      "email",
      "lawLevel",
      "country",
      "role",
      "roleGrantId",
      "avatarUrl",
      "isOnline",
      "lastSeenAtMs",
      "dailyGoalMinutes",
      "blockedUids",
      "aiTier",
      "aiTierUpdatedAtMs",
      "bookmarkedIds",
      "endorsedIds",
      "queuedIds",
      "readingProgress",
      "studySecondsByDate",
      "totalStudySeconds",
      "theme",
      "fontSize",
      "createdAt",
      "updatedAt",
    ]);
    const hasUnknownKeys = Object.keys(data).some((k) => !allowedUserKeys.has(k));

    const needsSchemaHeal =
      hasUnknownKeys ||
      typeof data.uid !== "string" ||
      !data.uid.trim() ||
      typeof data.email !== "string" ||
      !data.email.trim() ||
      !data.createdAt ||
      typeof data.displayName !== "string" ||
      !data.displayName.trim() ||
      typeof data.lawLevel !== "string" ||
      !data.lawLevel.trim() ||
      typeof data.country !== "string" ||
      !data.country.trim() ||
      typeof data.dailyGoalMinutes !== "number" ||
      !Array.isArray(data.bookmarkedIds) ||
      !Array.isArray(data.endorsedIds) ||
      typeof data.readingProgress !== "object" ||
      typeof data.studySecondsByDate !== "object" ||
      typeof data.totalStudySeconds !== "number" ||
      !data.theme ||
      !data.fontSize;

    const needsMergeSync =
      roleChanged ||
      needsSchemaHeal ||
      mergedBookmarks.length > remoteBookmarks.length ||
      mergedEndorsed.length > remoteEndorsed.length ||
      mergedQueued.length > remoteQueued.length ||
      Object.keys(localSeed.readingProgress).length > 0 ||
      Object.keys(localSeed.studySecondsByDate).length > 0;

    if (needsMergeSync) {
      const preservedUid =
        typeof data.uid === "string" && data.uid.trim() ? data.uid : user.uid;
      const preservedEmail =
        typeof data.email === "string" && data.email.trim()
          ? data.email
          : profile.email;
      const safeAvatar = sanitizeAvatarUrl(avatarUrl);
      const boundedBookmarks = mergedBookmarks.slice(0, 200);
      const boundedEndorsed = mergedEndorsed.slice(0, 200);
      const boundedQueued = mergedQueued.slice(0, 200);
      const boundedTotalSeconds = Math.max(0, Math.min(100_000_000, Math.round(totalStudySeconds)));
      const updatePayload: Record<string, unknown> = {
        uid: preservedUid,
        email: preservedEmail,
        displayName: clampString(profile.displayName, "Reader", 80),
        lawLevel: clampString(profile.lawLevel, "LL.B.", 60),
        country: clampString(cleanCountry, "Worldwide", 60),
        dailyGoalMinutes: Math.max(5, Math.min(480, Math.round(profile.dailyGoalMinutes))),
        bookmarkedIds: boundedBookmarks,
        endorsedIds: boundedEndorsed,
        queuedIds: boundedQueued,
        readingProgress: mergedProgress,
        studySecondsByDate: mergedStudyByDate,
        totalStudySeconds: boundedTotalSeconds,
        role: resolvedRole,
        theme,
        fontSize,
        updatedAt: serverTimestamp(),
      };
      if (!data.createdAt) {
        updatePayload.createdAt = serverTimestamp();
      }
      if (safeAvatar) {
        updatePayload.avatarUrl = safeAvatar;
      } else if (typeof data.avatarUrl === "string" && data.avatarUrl) {
        updatePayload.avatarUrl = "";
      }
      if (resolvedGrantId) {
        updatePayload.roleGrantId = resolvedGrantId;
      } else if (typeof data.roleGrantId === "string" && data.roleGrantId) {
        updatePayload.roleGrantId = "";
      }
      try {
        await updateDoc(ref, updatePayload);
      } catch {
        // Fallback: if full merge failed (e.g. legacy map size), ensure role promotion still writes cleanly
        if (roleChanged) {
          try {
            const rolePatch: Record<string, unknown> = {
              role: resolvedRole,
              updatedAt: serverTimestamp(),
            };
            if (resolvedGrantId) {
              rolePatch.roleGrantId = resolvedGrantId;
            }
            await updateDoc(ref, rolePatch);
          } catch {
            // Fall through to full doc heal
          }
        }
        try {
          await setDoc(ref, {
            ...updatePayload,
            createdAt: data.createdAt || serverTimestamp(),
          });
        } catch {
          // Non-fatal: partial/legacy schema doc must never block sign-in
        }
      }
    }

    await syncMemberDirectoryEntry({
      uid: profile.uid,
      displayName: profile.displayName,
      lawLevel: profile.lawLevel,
      country: profile.country || "Worldwide",
      role: resolvedRole,
      avatarUrl: profile.avatarUrl,
    });

    return {
      profile,
      bookmarkedIds: mergedBookmarks,
      endorsedIds: mergedEndorsed,
      queuedIds: mergedQueued,
      readingProgress: mergedProgress,
      studySecondsByDate: mergedStudyByDate,
      totalStudySeconds,
      theme,
      fontSize,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function syncMemberDirectoryEntry(input: {
  uid: string;
  displayName: string;
  lawLevel: string;
  country: string;
  role: AccountRole;
  avatarUrl?: string;
}): Promise<void> {
  if (!input.uid || !auth.currentUser || auth.currentUser.uid !== input.uid) {
    return;
  }
  try {
    const ref = doc(db, "memberDirectory", input.uid);
    const snap = await getDoc(ref);
    const cleanAvatar =
      input.avatarUrl !== undefined
        ? sanitizeAvatarUrl(input.avatarUrl)
        : undefined;

    if (!snap.exists()) {
      const createData: Record<string, unknown> = {
        uid: input.uid,
        displayName: clampString(input.displayName, "Law Student", 80),
        lawLevel: clampString(
          input.lawLevel,
          "Undergraduate Law / LL.B. (100L–200L)",
          60
        ),
        country: clampString(input.country, "Worldwide", 60),
        role: input.role,
        isOnline: true,
        lastSeenAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanAvatar) {
        createData.avatarUrl = cleanAvatar;
      }
      await setDoc(ref, createData);
    } else {
      const updateData: Record<string, unknown> = {
        displayName: clampString(input.displayName, "Law Student", 80),
        lawLevel: clampString(
          input.lawLevel,
          "Undergraduate Law / LL.B. (100L–200L)",
          60
        ),
        country: clampString(input.country, "Worldwide", 60),
        role: input.role,
        isOnline: true,
        lastSeenAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      };
      if (input.avatarUrl !== undefined) {
        updateData.avatarUrl = cleanAvatar ?? "";
      }
      await updateDoc(ref, updateData);
    }
  } catch {
    // Non-fatal sync
  }
}

export async function updateUserPresence(
  uid: string,
  online: boolean
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }
  const nowMs = Date.now();
  try {
    await updateDoc(doc(db, "memberDirectory", uid), {
      isOnline: online,
      lastSeenAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Attempt auto-heal of missing memberDirectory doc from user doc when going online
    if (online) {
      try {
        const userSnap = await getDoc(doc(db, "users", uid));
        if (userSnap.exists()) {
          const d = userSnap.data() as Record<string, unknown>;
          const role: AccountRole =
            d.role === "founder"
              ? "founder"
              : d.role === "member"
                ? "member"
                : "reader";
          await syncMemberDirectoryEntry({
            uid,
            displayName: String(d.displayName ?? "Law Student"),
            lawLevel: String(d.lawLevel ?? "Undergraduate Law / LL.B. (100L–200L)"),
            country: String(d.country ?? "Worldwide"),
            role,
            avatarUrl:
              typeof d.avatarUrl === "string" ? d.avatarUrl : undefined,
          });
        }
      } catch {
        // ignore non-fatal heal failure
      }
    }
  }
  try {
    await updateDoc(doc(db, "users", uid), {
      isOnline: online,
      lastSeenAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

type UserAccountPatch = Partial<{
  displayName: string;
  lawLevel: string;
  country: string;
  avatarUrl: string;
  dailyGoalMinutes: number;
  bookmarkedIds: string[];
  endorsedIds: string[];
  queuedIds: string[];
  readingProgress: Record<string, number>;
  studySecondsByDate: Record<string, number>;
  totalStudySeconds: number;
  theme: ReaderTheme;
  fontSize: ReaderFontSize;
}>;

async function updateUserAccountFieldsDirect(
  uid: string,
  patch: UserAccountPatch
): Promise<void> {
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.displayName !== undefined) {
    cleanPatch.displayName = clampString(patch.displayName, "Law Student", 80);
  }
  if (patch.lawLevel !== undefined) {
    cleanPatch.lawLevel = clampString(
      patch.lawLevel,
      "Undergraduate Law / LL.B. (100L–200L)",
      60
    );
  }
  if (patch.country !== undefined) {
    cleanPatch.country = clampString(patch.country, "Worldwide", 60);
  }
  if (patch.avatarUrl !== undefined) {
    cleanPatch.avatarUrl = sanitizeAvatarUrl(patch.avatarUrl);
  }
  if (patch.dailyGoalMinutes !== undefined) {
    cleanPatch.dailyGoalMinutes = Math.max(
      5,
      Math.min(480, Math.round(patch.dailyGoalMinutes))
    );
  }
  if (patch.bookmarkedIds !== undefined) {
    cleanPatch.bookmarkedIds = Array.from(new Set(patch.bookmarkedIds)).slice(
      0,
      200
    );
  }
  if (patch.endorsedIds !== undefined) {
    cleanPatch.endorsedIds = Array.from(new Set(patch.endorsedIds)).slice(
      0,
      200
    );
  }
  if (patch.queuedIds !== undefined) {
    cleanPatch.queuedIds = Array.from(new Set(patch.queuedIds)).slice(0, 200);
  }
  if (patch.readingProgress !== undefined) {
    cleanPatch.readingProgress = mergeProgressMaps({}, patch.readingProgress);
  }
  if (patch.studySecondsByDate !== undefined) {
    cleanPatch.studySecondsByDate = mergeStudySecondsMaps(
      {},
      patch.studySecondsByDate
    );
  }
  if (patch.totalStudySeconds !== undefined) {
    cleanPatch.totalStudySeconds = Math.max(
      0,
      Math.min(100000000, Math.round(patch.totalStudySeconds))
    );
  }
  if (patch.theme !== undefined) {
    cleanPatch.theme = patch.theme;
  }
  if (patch.fontSize !== undefined) {
    cleanPatch.fontSize = patch.fontSize;
  }

  const userRef = doc(db, "users", uid);
  await updateDoc(userRef, cleanPatch);

  if (
    patch.displayName !== undefined ||
    patch.lawLevel !== undefined ||
    patch.country !== undefined ||
    patch.avatarUrl !== undefined
  ) {
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        const role: AccountRole =
          d.role === "founder"
            ? "founder"
            : d.role === "member"
              ? "member"
              : "reader";
        await syncMemberDirectoryEntry({
          uid,
          displayName: String(d.displayName ?? "Law Student"),
          lawLevel: String(d.lawLevel ?? "Undergraduate Law / LL.B. (100L–200L)"),
          country: String(d.country ?? "Worldwide"),
          role,
          avatarUrl:
            patch.avatarUrl !== undefined
              ? String(cleanPatch.avatarUrl ?? "")
              : typeof d.avatarUrl === "string"
                ? d.avatarUrl
                : undefined,
        });
      }
    } catch {
      // ignore non-fatal directory mirror failure
    }
  }
}

export async function updateUserAccountFields(
  uid: string,
  patch: UserAccountPatch
): Promise<void> {
  const path = `users/${uid}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "updateUserAccountFields",
      path,
      label:
        patch.bookmarkedIds !== undefined
          ? "Sync bookmarks"
          : patch.endorsedIds !== undefined
            ? "Sync endorsements"
            : patch.displayName !== undefined ||
                patch.dailyGoalMinutes !== undefined ||
                patch.avatarUrl !== undefined
              ? "Update profile & avatar"
              : "Sync study progress & reading time",
      dedupeKey: `user_fields:${uid}`,
      mergeStrategy: "user_patch",
      payload: { uid, patch },
    },
    () => updateUserAccountFieldsDirect(uid, patch),
    undefined,
    (err) => handleFirestoreError(err, OperationType.UPDATE, path)
  );
}

export function subscribeUserNotes(
  uid: string,
  onData: (notes: MarginNote[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/notes`;
  const q = query(collection(db, "users", uid, "notes"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snapshot) => {
      const notes: MarginNote[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          articleId: String(data.articleId ?? ""),
          excerpt: String(data.excerpt ?? ""),
          note: String(data.note ?? ""),
          aiSummary:
            typeof data.aiSummary === "string" ? data.aiSummary : undefined,
          createdAt: String(data.createdAtLabel ?? "Saved"),
        };
      });
      onData(notes);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function saveUserNoteDirect(uid: string, note: MarginNote): Promise<void> {
  const safeId = note.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const payload: Record<string, unknown> = {
    id: safeId,
    uid,
    articleId: note.articleId.slice(0, 200),
    excerpt: clampString(note.excerpt, "Selected passage", 4000),
    note: clampString(note.note, "Margin note", 4000),
    createdAtLabel: clampString(note.createdAt, "Saved", 40),
    createdAt: serverTimestamp(),
  };
  if (note.aiSummary && note.aiSummary.trim()) {
    payload.aiSummary = note.aiSummary.trim().slice(0, 4000);
  }
  await setDoc(doc(db, "users", uid, "notes", safeId), payload);
}

export async function saveUserNote(uid: string, note: MarginNote): Promise<void> {
  const safeId = note.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/notes/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "saveUserNote",
      path,
      label: "Save margin note",
      dedupeKey: `note:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, note: { ...note, id: safeId } },
    },
    () => saveUserNoteDirect(uid, note),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function deleteUserNoteDirect(uid: string, noteId: string): Promise<void> {
  const safeId = noteId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "users", uid, "notes", safeId));
}

export async function deleteUserNote(uid: string, noteId: string): Promise<void> {
  const safeId = noteId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/notes/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "deleteUserNote",
      path,
      label: "Delete margin note",
      dedupeKey: `note:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, noteId: safeId },
    },
    () => deleteUserNoteDirect(uid, safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export function subscribeUserCustomArticles(
  uid: string,
  onData: (articles: JournalArticle[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/customArticles`;
  const q = query(
    collection(db, "users", uid, "customArticles"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: JournalArticle[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rebuilt = buildCustomArticle({
          title: String(data.title ?? "Untitled Legal Reading"),
          citation: String(data.citation ?? "Personal Course Packet"),
          author: String(data.author ?? "Student Reader"),
          rawText: String(data.rawText ?? ""),
        });
        const ts = data.createdAt as Timestamp | undefined;
        const publishedDate =
          ts && typeof ts.toDate === "function"
            ? ts.toDate().toLocaleDateString("en-US", {
                month: "short",
                year: "numeric",
              })
            : rebuilt.publishedDate;

        return {
          ...rebuilt,
          id: String(data.id ?? d.id),
          publishedDate,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function saveUserCustomArticleDirect(
  uid: string,
  article: JournalArticle,
  rawTextOverride?: string
): Promise<void> {
  const safeId = article.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const rawText = clampString(
    rawTextOverride ?? flattenArticleText(article),
    article.title,
    60000
  );

  await setDoc(doc(db, "users", uid, "customArticles", safeId), {
    id: safeId,
    uid,
    title: clampString(article.title, "Untitled Legal Reading", 300),
    citation: clampString(article.citation, "Personal Course Packet", 200),
    author: clampString(article.author, "Student Reader", 160),
    rawText,
    createdAt: serverTimestamp(),
  });
}

export async function saveUserCustomArticle(
  uid: string,
  article: JournalArticle,
  rawTextOverride?: string
): Promise<void> {
  const safeId = article.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/customArticles/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "saveUserCustomArticle",
      path,
      label: `Save custom reading: ${article.title.slice(0, 40)}`,
      dedupeKey: `customArticle:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, article, rawTextOverride },
    },
    () => saveUserCustomArticleDirect(uid, article, rawTextOverride),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function deleteUserCustomArticleDirect(
  uid: string,
  articleId: string
): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "users", uid, "customArticles", safeId));
}

export async function deleteUserCustomArticle(
  uid: string,
  articleId: string
): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/customArticles/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "deleteUserCustomArticle",
      path,
      label: "Delete custom reading",
      dedupeKey: `customArticle:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, articleId: safeId },
    },
    () => deleteUserCustomArticleDirect(uid, safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

function sanitizeChatMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.slice(-100).map((m) => {
    const names = Array.isArray(m.attachmentNames)
      ? m.attachmentNames
      : Array.isArray(m.images)
        ? m.images.map((img) => img.name)
        : [];

    const fallbackContent =
      names.length > 0 ? `[Uploaded ${names.length} picture(s)]` : "";

    const clean: ChatMessage = {
      id: String(m.id || `msg-${Date.now()}`).slice(0, 80),
      role: m.role === "user" ? "user" : "assistant",
      content: String(m.content || fallbackContent).slice(0, 8000),
    };
    if (names.length > 0) {
      clean.attachmentNames = names
        .slice(0, 4)
        .map((n) => String(n || "image").slice(0, 120));
    }
    if (Array.isArray(m.sources) && m.sources.length > 0) {
      clean.sources = m.sources.slice(0, 8).map((s) => ({
        title: String(s.title || s.url).slice(0, 180),
        url: String(s.url || "").slice(0, 400),
      }));
    }
    if (Array.isArray(m.generatedFiles) && m.generatedFiles.length > 0) {
      clean.generatedFiles = m.generatedFiles.slice(0, 4).map((f, idx) => ({
        id: String(f.id || `file-${idx}`).slice(0, 80),
        name: String(f.name || "document.txt").slice(0, 180),
        title: String(f.title || "Generated Document").slice(0, 180),
        ...(f.summary ? { summary: String(f.summary).slice(0, 320) } : {}),
        format: String(f.format || "txt").slice(0, 20),
        mimeType: String(f.mimeType || "text/plain").slice(0, 120),
        size: Math.max(0, Math.round(Number(f.size) || 0)),
        url: String(f.url || "").slice(0, 400),
        ...(f.previewText
          ? { previewText: String(f.previewText).slice(0, 1200) }
          : {}),
      }));
    }
    return clean;
  });
}

export function subscribeUserAiChats(
  uid: string,
  onData: (chats: AiChatSession[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/aiChats`;
  const q = query(
    collection(db, "users", uid, "aiChats"),
    orderBy("updatedAt", "desc"),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AiChatSession[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          title: String(data.title ?? "Legal Research Session"),
          mode: data.mode === "chat" ? "chat" : "research",
          articleId:
            typeof data.articleId === "string" ? data.articleId : undefined,
          articleTitle:
            typeof data.articleTitle === "string" ? data.articleTitle : undefined,
          messages: Array.isArray(data.messages)
            ? (data.messages as ChatMessage[])
            : [],
          createdAtLabel: String(data.createdAtLabel ?? "Saved"),
          updatedAtLabel: String(data.updatedAtLabel ?? "Saved"),
          updatedAtMs,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function saveUserAiChatDirect(
  uid: string,
  session: AiChatSession
): Promise<void> {
  const safeId = session.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "users", uid, "aiChats", safeId);
  const cleanMessages = sanitizeChatMessages(session.messages);

  const payloadBase: Record<string, unknown> = {
    title: clampString(session.title, "Legal Research Chat", 160),
    mode: session.mode === "chat" ? "chat" : "research",
    messages: cleanMessages,
    updatedAtLabel: clampString(session.updatedAtLabel, "Just now", 40),
    updatedAt: serverTimestamp(),
  };
  if (session.articleId && session.articleId.trim()) {
    payloadBase.articleId = session.articleId.trim().slice(0, 200);
  }
  if (session.articleTitle && session.articleTitle.trim()) {
    payloadBase.articleTitle = session.articleTitle.trim().slice(0, 300);
  }

  const existing = await getDoc(ref);
  if (!existing.exists()) {
    await setDoc(ref, {
      ...payloadBase,
      id: safeId,
      uid,
      createdAtLabel: clampString(session.createdAtLabel, "Today", 40),
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, payloadBase);
  }
}

export async function saveUserAiChat(
  uid: string,
  session: AiChatSession
): Promise<void> {
  const safeId = session.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/aiChats/${safeId}`;
  const cleanMessages = sanitizeChatMessages(session.messages);
  const cleanSession: AiChatSession = {
    ...session,
    id: safeId,
    messages: cleanMessages,
  };
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "saveUserAiChat",
      path,
      label: `Save AI chat: ${cleanSession.title.slice(0, 36)}`,
      dedupeKey: `aiChat:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, session: cleanSession },
    },
    () => saveUserAiChatDirect(uid, cleanSession),
    undefined,
    (err) => handleFirestoreError(err, OperationType.WRITE, path)
  );
}

async function deleteUserAiChatDirect(
  uid: string,
  chatId: string
): Promise<void> {
  const safeId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "users", uid, "aiChats", safeId));
}

export async function deleteUserAiChat(
  uid: string,
  chatId: string
): Promise<void> {
  const safeId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/aiChats/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "deleteUserAiChat",
      path,
      label: "Delete AI chat",
      dedupeKey: `aiChat:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, chatId: safeId },
    },
    () => deleteUserAiChatDirect(uid, safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export function subscribeDiscussions(
  onData: (threads: DiscussionThread[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "discussions";
  const q = query(
    collection(db, "discussions"),
    orderBy("updatedAt", "desc"),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const threads: DiscussionThread[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          title: String(data.title ?? "Untitled Discussion"),
          body: String(data.body ?? ""),
          category: String(
            data.category ?? "General Lounge"
          ) as DiscussionCategory,
          creatorUid: String(data.creatorUid ?? ""),
          creatorName: String(data.creatorName ?? "Law Student"),
          creatorTrack: String(data.creatorTrack ?? "Student"),
          creatorCountry: String(data.creatorCountry ?? "Worldwide"),
          replyCount:
            typeof data.replyCount === "number" ? data.replyCount : 0,
          lastMessagePreview: String(data.lastMessagePreview ?? ""),
          pinnedMessage: parsePinnedMessage(data.pinnedMessage),
          adminsOnly: Boolean(data.adminsOnly),
          editSettingsAdminsOnly:
            typeof data.editSettingsAdminsOnly === "boolean"
              ? data.editSettingsAdminsOnly
              : true,
          createdAtLabel: String(data.createdAtLabel ?? "Recent"),
          updatedAtLabel: String(data.updatedAtLabel ?? "Recent"),
          updatedAtMs,
        };
      });
      onData(threads);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function createDiscussionThreadDirect(input: {
  safeId: string;
  creator: StudentProfile;
  title: string;
  body: string;
  category: DiscussionCategory;
  nowLabel: string;
}): Promise<string> {
  const rawTitle = clampString(input.title, "Legal Discussion", 180);
  const safeTitle = rawTitle.length >= 3 ? rawTitle : `${rawTitle} Room`.slice(0, 180);
  await setDoc(doc(db, "discussions", input.safeId), {
    id: input.safeId,
    title: safeTitle,
    body: clampString(input.body, "Starting a peer discussion.", 4000),
    category: input.category,
    creatorUid: input.creator.uid,
    creatorName: clampString(input.creator.displayName, "Law Student", 80),
    creatorTrack: clampString(input.creator.lawLevel, "LL.B.", 60),
    creatorCountry: clampString(input.creator.country || "Worldwide", "Worldwide", 60),
    replyCount: 0,
    lastMessagePreview: "",
    adminsOnly: false,
    editSettingsAdminsOnly: true,
    createdAtLabel: input.nowLabel,
    updatedAtLabel: "Just now",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return input.safeId;
}

export async function createDiscussionThread(input: {
  creator: StudentProfile;
  title: string;
  body: string;
  category: DiscussionCategory;
}): Promise<string> {
  const safeId = `disc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `discussions/${safeId}`;
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const payload = { ...input, safeId, nowLabel };

  return executeFirestoreWriteWithSync(
    {
      uid: input.creator.uid,
      operation: "createDiscussionThread",
      path,
      label: `Start discussion: ${input.title.slice(0, 36)}`,
      dedupeKey: `disc:${safeId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => createDiscussionThreadDirect(payload),
    safeId,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

function parsePinnedMessage(raw: unknown): DiscussionPinnedMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const senderName = typeof obj.senderName === "string" ? obj.senderName.trim() : "";
  const preview = typeof obj.preview === "string" ? obj.preview : "";
  if (!id || !senderName) return null;
  const durationLabel =
    obj.durationLabel === "24h" ||
    obj.durationLabel === "7d" ||
    obj.durationLabel === "30d" ||
    obj.durationLabel === "permanent"
      ? obj.durationLabel
      : undefined;
  const expiresAtMs =
    obj.expiresAtMs === null
      ? null
      : typeof obj.expiresAtMs === "number" && Number.isFinite(obj.expiresAtMs) && obj.expiresAtMs >= 0
        ? Math.round(obj.expiresAtMs)
        : undefined;
  return {
    id: id.slice(0, 128),
    senderName: senderName.slice(0, 80),
    preview: preview.slice(0, 240),
    ...(expiresAtMs !== undefined ? { expiresAtMs } : {}),
    ...(durationLabel ? { durationLabel } : {}),
  };
}

function sanitizeReplyTo(replyTo?: DiscussionReplyPreview | null): DiscussionReplyPreview | undefined {
  if (!replyTo || !replyTo.id) return undefined;
  const clean: DiscussionReplyPreview = {
    id: String(replyTo.id).slice(0, 128),
    senderName: clampString(replyTo.senderName, "Member", 80),
    body: String(replyTo.body ?? "").slice(0, 500),
  };
  if (replyTo.attachmentSummary && replyTo.attachmentSummary.trim()) {
    clean.attachmentSummary = replyTo.attachmentSummary.trim().slice(0, 120);
  }
  return clean;
}

function parseRoomMessageDoc(
  docSnap: { id: string; data: () => Record<string, unknown> },
  fallbackRoomId: string,
  defaultName = "Law Student",
  defaultTrack = "Student"
): DiscussionMessage {
  const data = docSnap.data();
  const ts = data.createdAt as Timestamp | undefined;
  const createdAtMs =
    ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
  const rawAttachments = Array.isArray(data.attachments)
    ? (data.attachments as Array<Record<string, unknown>>)
        .slice(0, 4)
        .map((att, idx) => {
          const attId = String(att.id ?? `att-${idx}`).slice(0, 80);
          const attMime = String(att.mimeType ?? "application/octet-stream").slice(0, 120);
          const attUrl = String(att.url ?? "").slice(0, 400);
          const isRemoteOrDataUrl =
            attUrl.startsWith("/") ||
            attUrl.startsWith("http://") ||
            attUrl.startsWith("https://") ||
            attUrl.startsWith("data:") ||
            attUrl.startsWith("blob:");
          let resolvedKind: DiscussionAttachment["kind"] = "file";
          if (
            att.kind === "essay" ||
            attMime === "application/x-tjr-essay"
          ) {
            resolvedKind = "essay";
          } else if (
            att.kind === "quote" ||
            attMime === "application/x-tjr-quote"
          ) {
            resolvedKind = "quote";
          } else if (
            att.kind === "poll" ||
            attMime === "application/x-tjr-poll" ||
            Boolean(att.pollMeta)
          ) {
            resolvedKind = "poll";
          } else if (
            att.kind === "contact" ||
            attMime === "application/x-tjr-contact" ||
            Boolean(att.contactMeta)
          ) {
            resolvedKind = "contact";
          } else if (
            att.kind === "call" ||
            attId.startsWith("call-") ||
            attMime === "call/audio" ||
            attMime === "call/video" ||
            attMime === "call/scheduled-audio" ||
            attMime === "call/scheduled-video" ||
            attUrl.startsWith("call://") ||
            Boolean(att.scheduledCallMeta)
          ) {
            resolvedKind = "call";
          } else if (
            att.kind === "sticker" ||
            attId.startsWith("stk-") ||
            attMime === "text/sticker" ||
            (!isRemoteOrDataUrl && attUrl.length > 0 && attUrl.length <= 24)
          ) {
            resolvedKind = "sticker";
          } else if (
            att.kind === "image" ||
            att.kind === "video" ||
            att.kind === "audio"
          ) {
            resolvedKind = att.kind;
          } else if (attMime.startsWith("image/")) {
            resolvedKind = "image";
          } else if (attMime.startsWith("video/")) {
            resolvedKind = "video";
          } else if (attMime.startsWith("audio/")) {
            resolvedKind = "audio";
          }

          let essayMeta: DiscussionAttachmentEssayMeta | undefined;
          if (att.essayMeta && typeof att.essayMeta === "object") {
            const em = att.essayMeta as Record<string, unknown>;
            if (typeof em.articleId === "string" && em.articleId.trim()) {
              essayMeta = {
                articleId: em.articleId.slice(0, 160),
                title: String(em.title ?? att.name ?? "Legal Essay").slice(0, 160),
                author: String(em.author ?? "The Juris Review").slice(0, 90),
                subject: String(em.subject ?? "Legal Commentary").slice(0, 60),
                readTimeMinutes:
                  typeof em.readTimeMinutes === "number" && Number.isFinite(em.readTimeMinutes)
                    ? Math.max(1, Math.round(em.readTimeMinutes))
                    : 5,
                abstract: String(em.abstract ?? "").slice(0, 280),
                ...(typeof em.quotedText === "string" && em.quotedText.trim()
                  ? { quotedText: em.quotedText.trim().slice(0, 600) }
                  : {}),
                ...(typeof em.citation === "string" && em.citation.trim()
                  ? { citation: em.citation.trim().slice(0, 90) }
                  : {}),
                ...(typeof em.column === "string" && em.column.trim()
                  ? { column: em.column.trim().slice(0, 60) }
                  : {}),
              };
            }
          }

          let scheduledCallMeta: DiscussionAttachmentScheduledCallMeta | undefined;
          if (att.scheduledCallMeta && typeof att.scheduledCallMeta === "object") {
            const sc = att.scheduledCallMeta as Record<string, unknown>;
            if (typeof sc.callId === "string" && sc.callId.trim()) {
              scheduledCallMeta = {
                callId: sc.callId.slice(0, 100),
                title: String(sc.title ?? att.name ?? "Scheduled Call").slice(0, 120),
                ...(typeof sc.description === "string" && sc.description.trim()
                  ? { description: sc.description.trim().slice(0, 300) }
                  : {}),
                mode: sc.mode === "video" ? "video" : "audio",
                startsAtMs:
                  typeof sc.startsAtMs === "number" && Number.isFinite(sc.startsAtMs)
                    ? sc.startsAtMs
                    : Date.now(),
                endsAtMs:
                  typeof sc.endsAtMs === "number" && Number.isFinite(sc.endsAtMs)
                    ? sc.endsAtMs
                    : Date.now() + 1_800_000,
                dateLabel: String(sc.dateLabel ?? "Today").slice(0, 60),
                timeRangeLabel: String(sc.timeRangeLabel ?? "").slice(0, 60),
                organizerUid: String(sc.organizerUid ?? "").slice(0, 128),
                organizerName: String(sc.organizerName ?? "Member").slice(0, 80),
              };
            }
          }

          let pollMeta: DiscussionAttachmentPollMeta | undefined;
          if (att.pollMeta && typeof att.pollMeta === "object") {
            const pm = att.pollMeta as Record<string, unknown>;
            const rawOpts = Array.isArray(pm.options) ? pm.options : [];
            const opts = rawOpts
              .map((o) => String(o ?? "").trim().slice(0, 120))
              .filter(Boolean)
              .slice(0, 10);
            if (typeof pm.question === "string" && pm.question.trim() && opts.length >= 2) {
              const closesAtMs =
                pm.closesAtMs === null
                  ? null
                  : typeof pm.closesAtMs === "number" && Number.isFinite(pm.closesAtMs) && pm.closesAtMs > 0
                    ? Math.round(pm.closesAtMs)
                    : undefined;
              pollMeta = {
                id: String(pm.id ?? attId).slice(0, 100),
                question: pm.question.trim().slice(0, 240),
                options: opts,
                allowMultiple: pm.allowMultiple === true,
                ...(closesAtMs !== undefined ? { closesAtMs } : {}),
                ...(pm.anonymous === true ? { anonymous: true } : {}),
              };
            }
          }

          let contactMeta: DiscussionAttachmentContactMeta | undefined;
          if (att.contactMeta && typeof att.contactMeta === "object") {
            const cm = att.contactMeta as Record<string, unknown>;
            if (typeof cm.uid === "string" && cm.uid.trim() && typeof cm.displayName === "string") {
              contactMeta = {
                uid: cm.uid.trim().slice(0, 128),
                displayName: cm.displayName.trim().slice(0, 90) || "Member",
                track: String(cm.track ?? "Member").slice(0, 60),
                ...(typeof cm.country === "string" && cm.country.trim()
                  ? { country: cm.country.trim().slice(0, 60) }
                  : {}),
                ...(typeof cm.role === "string" && cm.role.trim()
                  ? { role: cm.role.trim().slice(0, 32) }
                  : {}),
                ...(typeof cm.username === "string" && cm.username.trim()
                  ? { username: cm.username.trim().slice(0, 40) }
                  : {}),
                ...(typeof cm.roleTag === "string" && cm.roleTag.trim()
                  ? { roleTag: cm.roleTag.trim().slice(0, 48) }
                  : {}),
                ...(typeof cm.avatarUrl === "string" && cm.avatarUrl.trim()
                  ? { avatarUrl: cm.avatarUrl.trim().slice(0, 400) }
                  : {}),
              };
            }
          }

          return {
            id: attId,
            name: String(att.name ?? "Attachment").slice(0, 180),
            mimeType: attMime,
            size: typeof att.size === "number" ? att.size : 0,
            kind: resolvedKind,
            url: attUrl,
            ...(typeof att.durationSec === "number" && Number.isFinite(att.durationSec)
              ? { durationSec: Math.max(0, Math.round(att.durationSec)) }
              : {}),
            ...(Array.isArray(att.waveform)
              ? {
                  waveform: (att.waveform as unknown[])
                    .slice(0, 40)
                    .map((n) => Math.max(4, Math.min(100, Math.round(Number(n) || 12)))),
                }
              : {}),
            ...(att.viewOnce === true ? { viewOnce: true } : {}),
            ...(essayMeta ? { essayMeta } : {}),
            ...(scheduledCallMeta ? { scheduledCallMeta } : {}),
            ...(pollMeta ? { pollMeta } : {}),
            ...(contactMeta ? { contactMeta } : {}),
          };
        })
        .filter((att) => Boolean(att.url))
    : undefined;

  let replyTo: DiscussionReplyPreview | undefined;
  if (data.replyTo && typeof data.replyTo === "object") {
    const r = data.replyTo as Record<string, unknown>;
    if (typeof r.id === "string" && r.id) {
      replyTo = {
        id: r.id.slice(0, 128),
        senderName: String(r.senderName ?? defaultName).slice(0, 80),
        body: String(r.body ?? "").slice(0, 500),
        ...(typeof r.attachmentSummary === "string" && r.attachmentSummary.trim()
          ? { attachmentSummary: r.attachmentSummary.slice(0, 120) }
          : {}),
      };
    }
  }

  let reactions: Record<string, string[]> | undefined;
  if (data.reactions && typeof data.reactions === "object" && !Array.isArray(data.reactions)) {
    const next: Record<string, string[]> = {};
    for (const [emoji, list] of Object.entries(data.reactions as Record<string, unknown>).slice(0, 16)) {
      if (Array.isArray(list)) {
        const cleanUids = list.filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 200);
        if (cleanUids.length > 0) next[emoji] = cleanUids;
      }
    }
    if (Object.keys(next).length > 0) reactions = next;
  }

  const hiddenForUids = Array.isArray(data.hiddenForUids)
    ? (data.hiddenForUids as unknown[]).filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 200)
    : undefined;

  const readBy = Array.isArray(data.readBy)
    ? (data.readBy as unknown[]).filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 200)
    : undefined;

  const starredByUids = Array.isArray(data.starredByUids)
    ? (data.starredByUids as unknown[]).filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 200)
    : undefined;

  const viewedOnceByUids = Array.isArray(data.viewedOnceByUids)
    ? (data.viewedOnceByUids as unknown[]).filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, 300)
    : undefined;

  return {
    id: docSnap.id || String(data.id ?? ""),
    discussionId: String(data.discussionId ?? fallbackRoomId),
    senderUid: String(data.senderUid ?? ""),
    senderName: String(data.senderName ?? defaultName),
    senderTrack: String(data.senderTrack ?? defaultTrack),
    senderCountry: String(data.senderCountry ?? "Worldwide"),
    body: String(data.body ?? ""),
    ...(rawAttachments && rawAttachments.length > 0 ? { attachments: rawAttachments } : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(data.edited === true ? { edited: true } : {}),
    ...(typeof data.editedAtLabel === "string" && data.editedAtLabel ? { editedAtLabel: data.editedAtLabel } : {}),
    ...(data.forwarded === true ? { forwarded: true } : {}),
    ...(hiddenForUids && hiddenForUids.length > 0 ? { hiddenForUids } : {}),
    ...(readBy && readBy.length > 0 ? { readBy } : {}),
    ...(reactions ? { reactions } : {}),
    ...(starredByUids && starredByUids.length > 0 ? { starredByUids } : {}),
    ...(viewedOnceByUids && viewedOnceByUids.length > 0 ? { viewedOnceByUids } : {}),
    ...(data.viewOnce === true ? { viewOnce: true } : {}),
    ...(data.stance === "perspective" ||
    data.stance === "counterpoint" ||
    data.stance === "question"
      ? { stance: data.stance as DiscussionReplyStance }
      : {}),
    createdAtLabel: String(data.createdAtLabel ?? "Just now"),
    createdAtMs,
  };
}

export function subscribeDiscussionMessages(
  discussionId: string,
  onData: (messages: DiscussionMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeId = discussionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `discussions/${safeId}/messages`;
  const q = query(
    collection(db, "discussions", safeId, "messages"),
    orderBy("createdAt", "asc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DiscussionMessage[] = snapshot.docs.map((d) =>
        parseRoomMessageDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }, safeId)
      );
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

function sanitizeAttachmentsForFirestore(attachments?: DiscussionAttachment[]) {
  return (attachments ?? [])
    .slice(0, 4)
    .map((att) => ({
      id: String(att.id).slice(0, 80),
      name: String(att.name || "File").slice(0, 180),
      mimeType: String(att.mimeType || "application/octet-stream").slice(0, 120),
      size: Math.max(0, Math.round(Number(att.size) || 0)),
      kind: att.kind,
      url: String(att.url || "").slice(0, 400),
      ...(typeof att.durationSec === "number" && Number.isFinite(att.durationSec)
        ? { durationSec: Math.max(0, Math.round(att.durationSec)) }
        : {}),
      ...(Array.isArray(att.waveform) && att.waveform.length > 0
        ? {
            waveform: att.waveform
              .slice(0, 40)
              .map((n) => Math.max(4, Math.min(100, Math.round(Number(n) || 12)))),
          }
        : {}),
      ...(att.viewOnce === true ? { viewOnce: true } : {}),
      ...(att.essayMeta
        ? {
            essayMeta: {
              articleId: String(att.essayMeta.articleId || "").slice(0, 160),
              title: String(att.essayMeta.title || att.name || "Essay").slice(0, 160),
              author: String(att.essayMeta.author || "The Juris Review").slice(0, 90),
              subject: String(att.essayMeta.subject || "Legal Commentary").slice(0, 60),
              readTimeMinutes: Math.max(1, Math.round(Number(att.essayMeta.readTimeMinutes) || 5)),
              abstract: String(att.essayMeta.abstract || "").slice(0, 280),
              ...(att.essayMeta.quotedText
                ? { quotedText: String(att.essayMeta.quotedText).slice(0, 600) }
                : {}),
              ...(att.essayMeta.citation
                ? { citation: String(att.essayMeta.citation).slice(0, 90) }
                : {}),
              ...(att.essayMeta.column
                ? { column: String(att.essayMeta.column).slice(0, 60) }
                : {}),
            },
          }
        : {}),
      ...(att.scheduledCallMeta
        ? {
            scheduledCallMeta: {
              callId: String(att.scheduledCallMeta.callId || "").slice(0, 100),
              title: String(att.scheduledCallMeta.title || att.name || "Scheduled Call").slice(0, 120),
              ...(att.scheduledCallMeta.description?.trim()
                ? { description: String(att.scheduledCallMeta.description).trim().slice(0, 300) }
                : {}),
              mode: att.scheduledCallMeta.mode === "video" ? "video" : "audio",
              startsAtMs: Number(att.scheduledCallMeta.startsAtMs) || Date.now(),
              endsAtMs: Number(att.scheduledCallMeta.endsAtMs) || Date.now() + 1_800_000,
              dateLabel: String(att.scheduledCallMeta.dateLabel || "Today").slice(0, 60),
              timeRangeLabel: String(att.scheduledCallMeta.timeRangeLabel || "").slice(0, 60),
              organizerUid: String(att.scheduledCallMeta.organizerUid || "").slice(0, 128),
              organizerName: String(att.scheduledCallMeta.organizerName || "Member").slice(0, 80),
            },
          }
        : {}),
      ...(att.pollMeta
        ? {
            pollMeta: {
              id: String(att.pollMeta.id || att.id).slice(0, 100),
              question: String(att.pollMeta.question || "Poll").slice(0, 240),
              options: (att.pollMeta.options ?? [])
                .map((o) => String(o || "").trim().slice(0, 120))
                .filter(Boolean)
                .slice(0, 10),
              allowMultiple: att.pollMeta.allowMultiple === true,
              ...(typeof att.pollMeta.closesAtMs === "number" && Number.isFinite(att.pollMeta.closesAtMs) && att.pollMeta.closesAtMs > 0
                ? { closesAtMs: Math.round(att.pollMeta.closesAtMs) }
                : att.pollMeta.closesAtMs === null
                  ? { closesAtMs: null }
                  : {}),
              ...(att.pollMeta.anonymous === true ? { anonymous: true } : {}),
            },
          }
        : {}),
      ...(att.contactMeta
        ? {
            contactMeta: {
              uid: String(att.contactMeta.uid || "").slice(0, 128),
              displayName: String(att.contactMeta.displayName || "Member").slice(0, 90),
              track: String(att.contactMeta.track || "Member").slice(0, 60),
              ...(att.contactMeta.country ? { country: String(att.contactMeta.country).slice(0, 60) } : {}),
              ...(att.contactMeta.role ? { role: String(att.contactMeta.role).slice(0, 32) } : {}),
              ...(att.contactMeta.username ? { username: String(att.contactMeta.username).slice(0, 40) } : {}),
              ...(att.contactMeta.roleTag ? { roleTag: String(att.contactMeta.roleTag).slice(0, 48) } : {}),
              ...(att.contactMeta.avatarUrl ? { avatarUrl: String(att.contactMeta.avatarUrl).slice(0, 400) } : {}),
            },
          }
        : {}),
    }))
    .filter((att) => Boolean(att.url));
}

function formatAttachmentPreviewLabel(
  cleanAttachments: ReturnType<typeof sanitizeAttachmentsForFirestore>,
  fileNoun = "file"
): string {
  if (cleanAttachments.length === 0) return "";
  const first = cleanAttachments[0];
  const firstKind = first?.kind;
  if (firstKind === "essay") {
    return `[Essay · ${first?.essayMeta?.title || first?.name || "Essay"}]`;
  }
  if (firstKind === "quote") {
    return `[Quoted Passage · ${first?.essayMeta?.title || first?.name || "Essay"}]`;
  }
  if (firstKind === "poll") {
    return `[Poll · ${first?.pollMeta?.question || first?.name || "Poll"}]`;
  }
  if (firstKind === "contact") {
    return `[Contact · ${first?.contactMeta?.displayName || first?.name || "Member"}]`;
  }
  if (firstKind === "call") {
    return first?.scheduledCallMeta
      ? `[Scheduled ${first.scheduledCallMeta.mode === "video" ? "Video" : "Voice"} Call · ${first.scheduledCallMeta.title}]`
      : `[${first?.name || "Call"}]`;
  }
  if (firstKind === "sticker") {
    return `[Sticker · ${first?.name || "Legal Sticker"}]`;
  }
  if (firstKind === "audio") {
    const dur =
      typeof first?.durationSec === "number"
        ? ` · ${Math.floor(first.durationSec / 60)}:${String(first.durationSec % 60).padStart(2, "0")}`
        : "";
    return first?.viewOnce === true ? `[View-once voice note${dur}]` : `[Voice note${dur}]`;
  }
  const noun =
    firstKind === "image" ? "picture" : firstKind === "video" ? "video" : fileNoun;
  if (first?.viewOnce === true && cleanAttachments.length === 1) {
    return `[View-once ${noun}]`;
  }
  return `[${cleanAttachments.length} ${noun}${cleanAttachments.length > 1 ? "s" : ""}]`;
}

async function sendDiscussionReplyDirect(input: {
  safeDiscId: string;
  msgId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
  nowLabel: string;
}): Promise<void> {
  const { safeDiscId, msgId, nowLabel } = input;
  const cleanAttachments = sanitizeAttachmentsForFirestore(input.attachments);

  const trimmedBody = input.body.trim().slice(0, 4000);
  const cleanBody =
    trimmedBody || (cleanAttachments.length > 0 ? "" : "Reply");
  const attachmentLabel = formatAttachmentPreviewLabel(cleanAttachments, "file");
  const isViewOnce = input.viewOnce === true;
  const previewText = isViewOnce
    ? cleanAttachments.length > 0
      ? attachmentLabel
      : "[View-once message]"
    : cleanBody || attachmentLabel;
  const preview = clampString(
    `${input.sender.displayName.split(/\s+/)[0]}: ${previewText}`,
    previewText,
    240
  );

  const threadRef = doc(db, "discussions", safeDiscId);
  const batch = writeBatch(db);
  const msgRef = doc(db, "discussions", safeDiscId, "messages", msgId);
  const msgPayload: Record<string, unknown> = {
    id: msgId,
    discussionId: safeDiscId,
    senderUid: input.sender.uid,
    senderName: clampString(input.sender.displayName, "Law Student", 80),
    senderTrack: clampString(input.sender.lawLevel, "LL.B.", 60),
    senderCountry: clampString(input.sender.country || "Worldwide", "Worldwide", 60),
    body: cleanBody,
    readBy: [input.sender.uid],
    createdAtLabel: nowLabel,
    createdAt: serverTimestamp(),
  };
  if (cleanAttachments.length > 0) {
    msgPayload.attachments = cleanAttachments;
  }
  const cleanReply = sanitizeReplyTo(input.replyTo);
  if (cleanReply) {
    msgPayload.replyTo = cleanReply;
  }
  if (input.forwarded) {
    msgPayload.forwarded = true;
  }
  if (isViewOnce) {
    msgPayload.viewOnce = true;
  }
  if (
    input.stance === "perspective" ||
    input.stance === "counterpoint" ||
    input.stance === "question"
  ) {
    msgPayload.stance = input.stance;
  }

  batch.set(msgRef, msgPayload);
  batch.update(threadRef, {
    replyCount: increment(1),
    lastMessagePreview: preview,
    updatedAtLabel: nowLabel,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function sendDiscussionReply(input: {
  discussionId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
}): Promise<void> {
  const safeDiscId = input.discussionId
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 128);
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `discussions/${safeDiscId}/messages/${msgId}`;
  const nowLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const payload = {
    safeDiscId,
    msgId,
    sender: input.sender,
    body: input.body,
    attachments: input.attachments,
    replyTo: input.replyTo,
    forwarded: input.forwarded,
    viewOnce: input.viewOnce,
    stance: input.stance,
    nowLabel,
  };

  return executeFirestoreWriteWithSync(
    {
      uid: input.sender.uid,
      operation: "sendDiscussionReply",
      path,
      label: "Post discussion reply",
      dedupeKey: `disc_msg:${safeDiscId}:${msgId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => sendDiscussionReplyDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function deleteDiscussionThreadDirect(discussionId: string): Promise<void> {
  const safeId = discussionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "discussions", safeId));
}

export async function deleteDiscussionThread(
  discussionId: string
): Promise<void> {
  const safeId = discussionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `discussions/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteDiscussionThread",
      path,
      label: "Delete discussion topic",
      dedupeKey: `disc:${safeId}`,
      mergeStrategy: "replace",
      payload: { discussionId: safeId },
    },
    () => deleteDiscussionThreadDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

async function deleteDiscussionMessageDirect(
  discussionId: string,
  messageId: string
): Promise<void> {
  const safeDiscId = discussionId
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "discussions", safeDiscId, "messages", safeMsgId));
}

export async function deleteDiscussionMessage(
  discussionId: string,
  messageId: string
): Promise<void> {
  const safeDiscId = discussionId
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `discussions/${safeDiscId}/messages/${safeMsgId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteDiscussionMessage",
      path,
      label: "Delete discussion message",
      dedupeKey: `disc_msg:${safeDiscId}:${safeMsgId}`,
      mergeStrategy: "replace",
      payload: { discussionId: safeDiscId, messageId: safeMsgId },
    },
    () => deleteDiscussionMessageDirect(safeDiscId, safeMsgId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export function subscribeRoleGrants(
  onData: (entries: RoleGrantEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "roleGrants";
  const q = query(
    collection(db, "roleGrants"),
    orderBy("updatedAt", "desc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: RoleGrantEntry[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          email: String(data.email ?? ""),
          role: data.role === "founder" ? "founder" : "member",
          label: String(data.label ?? "TJR Member"),
          addedByUid: String(data.addedByUid ?? ""),
          addedByEmail: String(data.addedByEmail ?? ""),
          createdAtLabel: String(data.createdAtLabel ?? "Confirmed"),
          updatedAtMs,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeOwnRoleGrant(
  email: string,
  onGrantChange: (grant: { role: "member" | "founder"; grantId: string } | null) => void
): () => void {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || BOOTSTRAP_FOUNDER_EMAILS.has(cleanEmail)) {
    return () => {};
  }
  let cancelled = false;
  let unsubSnap: (() => void) | null = null;

  void emailToGrantId(cleanEmail)
    .then((grantId) => {
      if (cancelled) return;
      const grantRef = doc(db, "roleGrants", grantId);
      unsubSnap = onSnapshot(
        grantRef,
        (snap) => {
          if (cancelled) return;
          if (!snap.exists()) {
            onGrantChange(null);
            return;
          }
          const data = snap.data() as Record<string, unknown>;
          const role =
            data.role === "founder"
              ? "founder"
              : data.role === "member"
                ? "member"
                : null;
          if (role) {
            onGrantChange({ role, grantId });
          } else {
            onGrantChange(null);
          }
        },
        () => {
          // Ignore transient listener errors while offline or transitioning auth state
        }
      );
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (unsubSnap) unsubSnap();
  };
}

async function upsertRoleGrantDirect(input: {
  grantId: string;
  cleanEmail: string;
  cleanLabel: string;
  role: "member" | "founder";
  addedByUid: string;
  addedByEmail: string;
  nowLabel: string;
}): Promise<void> {
  const ref = doc(db, "roleGrants", input.grantId);
  const existing = await getDoc(ref);
  if (!existing.exists()) {
    await setDoc(ref, {
      id: input.grantId,
      email: input.cleanEmail,
      role: input.role,
      label: input.cleanLabel,
      addedByUid: input.addedByUid,
      addedByEmail: clampString(input.addedByEmail, "founder@tjr", 160),
      createdAtLabel: input.nowLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      role: input.role,
      label: input.cleanLabel,
      addedByUid: input.addedByUid,
      addedByEmail: clampString(input.addedByEmail, "founder@tjr", 160),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function upsertRoleGrant(input: {
  email: string;
  role: "member" | "founder";
  label?: string;
  addedByUid: string;
  addedByEmail: string;
}): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 160);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid Gmail or email address.");
  }
  const grantId = await emailToGrantId(cleanEmail);
  const path = `roleGrants/${grantId}`;
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const cleanLabel = clampString(
    input.label || cleanEmail.split("@")[0] || "Confirmed User",
    "Confirmed User",
    80
  );
  const payload = {
    grantId,
    cleanEmail,
    cleanLabel,
    role: input.role,
    addedByUid: input.addedByUid,
    addedByEmail: input.addedByEmail,
    nowLabel,
  };

  return executeFirestoreWriteWithSync(
    {
      uid: input.addedByUid,
      operation: "upsertRoleGrant",
      path,
      label: `Confirm ${input.role} Gmail: ${cleanEmail}`,
      dedupeKey: `grant:${grantId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => upsertRoleGrantDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.WRITE, path)
  );
}

async function deleteRoleGrantDirect(grantId: string): Promise<void> {
  const safeId = grantId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "roleGrants", safeId));
}

export async function deleteRoleGrant(grantId: string): Promise<void> {
  const safeId = grantId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `roleGrants/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteRoleGrant",
      path,
      label: "Remove confirmed Gmail entry",
      dedupeKey: `grant:${safeId}`,
      mergeStrategy: "replace",
      payload: { grantId: safeId },
    },
    () => deleteRoleGrantDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export function subscribeFounderNotices(
  onData: (notices: FounderNotice[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "founderNotices";
  const q = query(
    collection(db, "founderNotices"),
    orderBy("createdAt", "desc"),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: FounderNotice[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt as Timestamp | undefined;
        const updatedTs = data.updatedAt as Timestamp | undefined;
        const createdAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        const updatedAtMs =
          updatedTs && typeof updatedTs.toMillis === "function"
            ? updatedTs.toMillis()
            : undefined;
        const cleanImage = sanitizeNoticeImageUrl(
          typeof data.image === "string" ? data.image : undefined
        );
        const cleanCaption =
          typeof data.imageCaption === "string" && data.imageCaption.trim()
            ? data.imageCaption.trim().slice(0, 240)
            : undefined;
        return {
          id: String(data.id ?? d.id),
          title: String(data.title ?? "Founder Notice"),
          body: String(data.body ?? ""),
          priority: data.priority === "urgent" ? "urgent" : "standard",
          ...(cleanImage ? { image: cleanImage } : {}),
          ...(cleanImage && cleanCaption ? { imageCaption: cleanCaption } : {}),
          authorUid: String(data.authorUid ?? ""),
          authorName: String(data.authorName ?? "Founder"),
          createdAtLabel: String(data.createdAtLabel ?? "Recent"),
          createdAtMs,
          ...(updatedAtMs ? { updatedAtMs } : {}),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function createFounderNoticeDirect(input: {
  safeId: string;
  title: string;
  body: string;
  priority: "standard" | "urgent";
  image?: string;
  imageCaption?: string;
  authorUid: string;
  authorName: string;
  nowLabel: string;
}): Promise<void> {
  const cleanImage = sanitizeNoticeImageUrl(input.image || "");
  const cleanCaption = clampString(input.imageCaption || "", "", 240);
  await setDoc(doc(db, "founderNotices", input.safeId), {
    id: input.safeId,
    title: clampString(input.title, "Founder Directive", 160),
    body: clampString(input.body, "Official editorial notice.", 4000),
    priority: input.priority === "urgent" ? "urgent" : "standard",
    ...(cleanImage ? { image: cleanImage } : {}),
    ...(cleanImage && cleanCaption ? { imageCaption: cleanCaption } : {}),
    authorUid: input.authorUid,
    authorName: clampString(input.authorName, "TJR Founder", 80),
    createdAtLabel: input.nowLabel,
    createdAt: serverTimestamp(),
  });
}

export async function createFounderNotice(input: {
  title: string;
  body: string;
  priority: "standard" | "urgent";
  image?: string;
  imageCaption?: string;
  authorUid: string;
  authorName: string;
}): Promise<void> {
  const safeId = `notice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `founderNotices/${safeId}`;
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const cleanImage = sanitizeNoticeImageUrl(input.image || "");
  const cleanCaption = clampString(input.imageCaption || "", "", 240);
  const payload = {
    ...input,
    ...(cleanImage ? { image: cleanImage } : { image: undefined }),
    ...(cleanImage && cleanCaption ? { imageCaption: cleanCaption } : { imageCaption: undefined }),
    safeId,
    nowLabel,
  };
  return executeFirestoreWriteWithSync(
    {
      uid: input.authorUid,
      operation: "createFounderNotice",
      path,
      label: `Post founder directive: ${input.title.slice(0, 32)}`,
      dedupeKey: `notice:${safeId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => createFounderNoticeDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function updateFounderNoticeDirect(input: {
  safeId: string;
  title: string;
  body: string;
  priority: "standard" | "urgent";
  image?: string;
  imageCaption?: string;
}): Promise<void> {
  const cleanImage = sanitizeNoticeImageUrl(input.image || "");
  const cleanCaption = cleanImage ? (input.imageCaption || "").trim().slice(0, 240) : "";
  await updateDoc(doc(db, "founderNotices", input.safeId), {
    title: clampString(input.title, "Founder Directive", 160),
    body: clampString(input.body, "Official editorial notice.", 4000),
    priority: input.priority === "urgent" ? "urgent" : "standard",
    image: cleanImage,
    imageCaption: cleanCaption,
    updatedAt: serverTimestamp(),
  });
}

export async function updateFounderNotice(input: {
  noticeId: string;
  title: string;
  body: string;
  priority: "standard" | "urgent";
  image?: string;
  imageCaption?: string;
}): Promise<void> {
  const safeId = input.noticeId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `founderNotices/${safeId}`;
  const cleanImage = sanitizeNoticeImageUrl(input.image || "");
  const cleanCaption = cleanImage ? (input.imageCaption || "").trim().slice(0, 240) : "";
  const payload = {
    safeId,
    title: input.title,
    body: input.body,
    priority: input.priority,
    image: cleanImage,
    imageCaption: cleanCaption,
  };
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "updateFounderNotice",
      path,
      label: `Update founder directive: ${input.title.slice(0, 32)}`,
      dedupeKey: `notice:${safeId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => updateFounderNoticeDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.UPDATE, path)
  );
}

async function deleteFounderNoticeDirect(noticeId: string): Promise<void> {
  const safeId = noticeId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "founderNotices", safeId));
}

export async function deleteFounderNotice(noticeId: string): Promise<void> {
  const safeId = noticeId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `founderNotices/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteFounderNotice",
      path,
      label: "Delete founder directive",
      dedupeKey: `notice:${safeId}`,
      mergeStrategy: "replace",
      payload: { noticeId: safeId },
    },
    () => deleteFounderNoticeDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export async function deleteCurrentUserAccount(
  currentPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error("No active signed-in account found.");
  }
  if (!currentPassword) {
    throw new Error("Please enter your password to confirm account deletion.");
  }

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);

  const uid = user.uid;
  const subcollections = ["notes", "customArticles", "aiChats", "flashcards"] as const;

  for (const sub of subcollections) {
    const snap = await getDocs(collection(db, "users", uid, sub));
    if (!snap.empty) {
      let batch = writeBatch(db);
      let ops = 0;
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
        ops++;
        if (ops >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      }
      if (ops > 0) {
        await batch.commit();
      }
    }
  }

  try {
    await deleteDoc(doc(db, "memberDirectory", uid));
  } catch {
    // ignore missing directory doc
  }

  try {
    await deleteDoc(doc(db, "users", uid));
  } catch (err) {
    // Ignore missing profile doc if user hadn't completed setup
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("not-found")) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  }

  await deleteUser(user);
}

function sanitizeEditorialUrl(url?: string): string {
  const clean = (url || "").trim().slice(0, 500);
  if (!clean) return "";
  if (
    clean.startsWith("https://") ||
    /^\/api\/(media|discussions)\/files\/[a-zA-Z0-9._-]+$/.test(clean) ||
    /^\/assets\/[A-Za-z0-9._/-]+$/.test(clean)
  ) {
    return clean;
  }
  return "";
}

function sanitizeNoticeImageUrl(url?: string): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  if (
    raw.length <= 200_000 &&
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw)
  ) {
    return raw;
  }
  return sanitizeEditorialUrl(raw);
}

function sanitizeAvatarUrl(url?: string): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  if (
    raw.length <= 90000 &&
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw)
  ) {
    return raw;
  }
  return sanitizeEditorialUrl(raw);
}

function sanitizeMediaItems(
  items: unknown,
  maxItems: number
): ArticleMediaItem[] {
  if (!Array.isArray(items)) return [];
  const clean: ArticleMediaItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rawUrl = sanitizeEditorialUrl(
      String((item as Record<string, unknown>).url ?? "")
    );
    if (!rawUrl) continue;
    const rawCaption = String((item as Record<string, unknown>).caption ?? "")
      .trim()
      .slice(0, 240);
    clean.push(rawCaption ? { url: rawUrl, caption: rawCaption } : { url: rawUrl });
    if (clean.length >= maxItems) break;
  }
  return clean;
}

export function subscribePublishedArticles(
  onData: (articles: JournalArticle[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "publishedArticles";
  const q = query(
    collection(db, "publishedArticles"),
    where("status", "==", "published"),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const itemsWithTime = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt as Timestamp | undefined;
        const createdAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        const tier =
          data.featuredTier === "lead" || data.featuredTier === "archive"
            ? data.featuredTier
            : "featured";
        const mediaImages = sanitizeMediaItems(data.mediaImages, 6);
        const mediaVideos = sanitizeMediaItems(data.mediaVideos, 3);
        const sharedPlatforms = Array.isArray(data.sharedPlatforms)
          ? (data.sharedPlatforms as unknown[])
              .filter((p): p is string => typeof p === "string" && p.length <= 40)
              .slice(0, 10)
          : undefined;
        const article = buildPublishedArticle({
          id: String(data.id ?? d.id),
          authorUid: String(data.authorUid ?? ""),
          title: String(data.title ?? "Untitled Essay"),
          subtitle: typeof data.subtitle === "string" ? data.subtitle : "",
          author: String(data.author ?? "TJR Writer"),
          affiliation: String(
            data.affiliation ?? "The Juris Review Collective"
          ),
          citation: String(data.citation ?? "TJR Digital Edition"),
          subject: String(
            data.subject ?? "Constitutional Law"
          ) as LegalSubject,
          column: String(
            data.column ?? "Opinion Corner"
          ) as EditorialColumn,
          featuredTier: tier,
          publishedDate: String(data.publishedDate ?? "Recent"),
          readTimeMinutes:
            typeof data.readTimeMinutes === "number"
              ? data.readTimeMinutes
              : undefined,
          abstract: typeof data.abstract === "string" ? data.abstract : "",
          syllabusTakeaway:
            typeof data.syllabusTakeaway === "string"
              ? data.syllabusTakeaway
              : "",
          rawText: String(data.rawText ?? ""),
          image: typeof data.image === "string" ? data.image : undefined,
          imageCaption:
            typeof data.imageCaption === "string"
              ? data.imageCaption
              : undefined,
          video: typeof data.video === "string" ? data.video : undefined,
          videoCaption:
            typeof data.videoCaption === "string"
              ? data.videoCaption
              : undefined,
          mediaImages,
          mediaVideos,
          sharedPlatforms,
          approvedByName:
            typeof data.approvedByName === "string"
              ? data.approvedByName
              : undefined,
          submittedByUid:
            typeof data.submittedByUid === "string"
              ? data.submittedByUid
              : undefined,
        });
        return { article, createdAtMs };
      });

      itemsWithTime.sort((a, b) => {
        if (
          a.article.featuredTier === "lead" &&
          b.article.featuredTier !== "lead"
        ) {
          return -1;
        }
        if (
          b.article.featuredTier === "lead" &&
          a.article.featuredTier !== "lead"
        ) {
          return 1;
        }
        return b.createdAtMs - a.createdAtMs;
      });

      onData(itemsWithTime.map((item) => item.article));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function publishEssayDirect(input: {
  safeId: string;
  publishedDate: string;
  authorUid: string;
  title: string;
  subtitle?: string;
  author: string;
  affiliation: string;
  citation?: string;
  subject: Exclude<LegalSubject, "My Readings">;
  column: EditorialColumn;
  featuredTier: "lead" | "featured" | "archive";
  abstract?: string;
  syllabusTakeaway?: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
}): Promise<string> {
  const cleanRawText = clampString(input.rawText, "", 60000);
  const { readTimeMinutes, fallbackAbstract } = parseRawBodyToSections(
    cleanRawText,
    "I. Introduction"
  );

  const payload: Record<string, unknown> = {
    id: input.safeId,
    authorUid: input.authorUid,
    status: "published",
    title: clampString(input.title, "Untitled Legal Essay", 300),
    subtitle: (input.subtitle || "").trim().slice(0, 300),
    author: clampString(input.author, "TJR Writer", 160),
    affiliation: clampString(
      input.affiliation,
      "The Juris Review Editorial Collective",
      160
    ),
    citation: clampString(
      input.citation || "TJR Digital Publication",
      "TJR Digital Publication",
      200
    ),
    subject: input.subject,
    column: input.column,
    featuredTier: input.featuredTier,
    publishedDate: input.publishedDate.slice(0, 40),
    readTimeMinutes: Math.max(1, Math.min(180, readTimeMinutes)),
    abstract: clampString(
      input.abstract || fallbackAbstract,
      fallbackAbstract || "Editorial legal essay.",
      2000
    ),
    syllabusTakeaway: clampString(
      input.syllabusTakeaway ||
        `Published in ${input.column}. Study key arguments with TJR AI tools.`,
      "Editorial essay published in The Juris Review.",
      2000
    ),
    rawText: cleanRawText,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const cleanImage = sanitizeEditorialUrl(input.image);
  if (cleanImage) {
    payload.image = cleanImage;
  }
  const cleanCaption = (input.imageCaption || "").trim().slice(0, 240);
  if (cleanCaption) {
    payload.imageCaption = cleanCaption;
  }
  const cleanVideo = sanitizeEditorialUrl(input.video);
  if (cleanVideo) {
    payload.video = cleanVideo;
  }
  const cleanVideoCaption = (input.videoCaption || "").trim().slice(0, 240);
  if (cleanVideoCaption) {
    payload.videoCaption = cleanVideoCaption;
  }
  const cleanMediaImages = sanitizeMediaItems(input.mediaImages, 6);
  if (cleanMediaImages.length > 0) {
    payload.mediaImages = cleanMediaImages;
  }
  const cleanMediaVideos = sanitizeMediaItems(input.mediaVideos, 3);
  if (cleanMediaVideos.length > 0) {
    payload.mediaVideos = cleanMediaVideos;
  }

  await setDoc(doc(db, "publishedArticles", input.safeId), payload);
  return input.safeId;
}

export async function publishEssay(input: {
  authorUid: string;
  title: string;
  subtitle?: string;
  author: string;
  affiliation: string;
  citation?: string;
  subject: Exclude<LegalSubject, "My Readings">;
  column: EditorialColumn;
  featuredTier: "lead" | "featured" | "archive";
  abstract?: string;
  syllabusTakeaway?: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
}): Promise<string> {
  const cleanRawText = clampString(input.rawText, "", 60000);
  if (cleanRawText.length < 10) {
    throw new Error("Essay body must be at least 10 characters.");
  }

  const safeId = `essay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `publishedArticles/${safeId}`;
  const publishedDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const payload = { ...input, safeId, publishedDate };

  return executeFirestoreWriteWithSync(
    {
      uid: input.authorUid,
      operation: "publishEssay",
      path,
      label: `Publish essay: ${input.title.slice(0, 36)}`,
      dedupeKey: `pub_essay:${safeId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => publishEssayDirect(payload),
    safeId,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function markEssaySharedPlatformDirect(
  articleId: string,
  platformId: string
): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const cleanPlatform = platformId.trim().toLowerCase().slice(0, 40);
  if (!cleanPlatform || !safeId) return;

  const ref = doc(db, "publishedArticles", safeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const existing = Array.isArray(snap.data()?.sharedPlatforms)
    ? (snap.data()?.sharedPlatforms as string[])
    : [];
  const next = Array.from(new Set([...existing, cleanPlatform])).slice(0, 10);
  await updateDoc(ref, {
    sharedPlatforms: next,
    updatedAt: serverTimestamp(),
  });
}

export async function markEssaySharedPlatform(
  articleId: string,
  platformId: string
): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const cleanPlatform = platformId.trim().toLowerCase().slice(0, 40);
  if (!cleanPlatform || !safeId) return;

  try {
    await executeFirestoreWriteWithSync(
      {
        uid: auth.currentUser?.uid ?? "",
        operation: "markEssaySharedPlatform",
        path: `publishedArticles/${safeId}`,
        label: `Record social share (${cleanPlatform})`,
        dedupeKey: `share_essay:${safeId}:${cleanPlatform}`,
        mergeStrategy: "replace",
        payload: { articleId: safeId, platformId: cleanPlatform },
      },
      () => markEssaySharedPlatformDirect(safeId, cleanPlatform),
      undefined,
      (err) => {
        throw err;
      }
    );
  } catch {
    // Non-owners/readers sharing an essay should still complete the social post cleanly
  }
}

async function deletePublishedEssayDirect(articleId: string): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "publishedArticles", safeId));
}

export async function deletePublishedEssay(articleId: string): Promise<void> {
  const safeId = articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `publishedArticles/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deletePublishedEssay",
      path,
      label: "Delete published essay",
      dedupeKey: `pub_essay:${safeId}`,
      mergeStrategy: "replace",
      payload: { articleId: safeId },
    },
    () => deletePublishedEssayDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

function parseEssaySubmissionDoc(
  id: string,
  data: Record<string, unknown>
): EssaySubmission {
  const ts = data.createdAt as Timestamp | undefined;
  const createdAtMs =
    ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
  const tier =
    data.featuredTier === "lead" || data.featuredTier === "archive"
      ? data.featuredTier
      : "featured";
  const status =
    data.status === "approved" || data.status === "declined"
      ? data.status
      : "pending";
  const submitterRole: AccountRole =
    data.submitterRole === "founder"
      ? "founder"
      : data.submitterRole === "member"
        ? "member"
        : "reader";

  const mediaImages = sanitizeMediaItems(data.mediaImages, 6);
  const mediaVideos = sanitizeMediaItems(data.mediaVideos, 3);

  return {
    id: String(data.id ?? id),
    submitterUid: String(data.submitterUid ?? ""),
    submitterName: String(data.submitterName ?? "Contributor"),
    submitterRole,
    orderedByFounder: String(data.orderedByFounder ?? "Any TJR Founder"),
    status,
    title: String(data.title ?? "Untitled Essay"),
    subtitle: String(data.subtitle ?? ""),
    author: String(data.author ?? "Contributor"),
    affiliation: String(data.affiliation ?? "TJR Contributor"),
    citation: String(data.citation ?? "TJR Digital Submission"),
    subject: String(data.subject ?? "Constitutional Law") as Exclude<
      LegalSubject,
      "My Readings"
    >,
    column: String(data.column ?? "Guest Writers' Monday") as EditorialColumn,
    featuredTier: tier,
    abstract: String(data.abstract ?? ""),
    syllabusTakeaway: String(data.syllabusTakeaway ?? ""),
    rawText: String(data.rawText ?? ""),
    image: typeof data.image === "string" ? data.image : undefined,
    imageCaption:
      typeof data.imageCaption === "string" ? data.imageCaption : undefined,
    video: typeof data.video === "string" ? data.video : undefined,
    videoCaption:
      typeof data.videoCaption === "string" ? data.videoCaption : undefined,
    mediaImages: mediaImages.length > 0 ? mediaImages : undefined,
    mediaVideos: mediaVideos.length > 0 ? mediaVideos : undefined,
    reviewedByUid:
      typeof data.reviewedByUid === "string" ? data.reviewedByUid : undefined,
    reviewedByName:
      typeof data.reviewedByName === "string" ? data.reviewedByName : undefined,
    reviewNote:
      typeof data.reviewNote === "string" ? data.reviewNote : undefined,
    publishedArticleId:
      typeof data.publishedArticleId === "string"
        ? data.publishedArticleId
        : undefined,
    createdAtLabel: String(data.createdAtLabel ?? "Submitted"),
    createdAtMs,
  };
}

async function submitEssayForApprovalDirect(input: {
  safeId: string;
  createdAtLabel: string;
  submitter: StudentProfile;
  orderedByFounder: string;
  title: string;
  subtitle?: string;
  author: string;
  affiliation: string;
  citation?: string;
  subject: Exclude<LegalSubject, "My Readings">;
  column: EditorialColumn;
  featuredTier: "lead" | "featured" | "archive";
  abstract?: string;
  syllabusTakeaway?: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
}): Promise<string> {
  const cleanRawText = clampString(input.rawText, "", 60000);
  const { fallbackAbstract } = parseRawBodyToSections(
    cleanRawText,
    "I. Introduction"
  );

  const payload: Record<string, unknown> = {
    id: input.safeId,
    submitterUid: input.submitter.uid,
    submitterName: clampString(input.submitter.displayName, "TJR Contributor", 80),
    submitterRole: input.submitter.role || "reader",
    orderedByFounder: clampString(
      input.orderedByFounder || "Any TJR Founder",
      "Any TJR Founder",
      160
    ),
    status: "pending",
    title: clampString(input.title, "Untitled Legal Essay", 300),
    subtitle: (input.subtitle || "").trim().slice(0, 300),
    author: clampString(input.author, input.submitter.displayName, 160),
    affiliation: clampString(
      input.affiliation,
      input.submitter.lawLevel || "Contributor",
      160
    ),
    citation: clampString(
      input.citation || "TJR Submitted Manuscript",
      "TJR Submitted Manuscript",
      200
    ),
    subject: input.subject,
    column: input.column,
    featuredTier: input.featuredTier,
    abstract: clampString(
      input.abstract || fallbackAbstract,
      fallbackAbstract || "Submitted essay.",
      2000
    ),
    syllabusTakeaway: clampString(
      input.syllabusTakeaway ||
        `Submitted to ${input.column} for Founder review.`,
      "Contributor essay submitted to The Juris Review.",
      2000
    ),
    rawText: cleanRawText,
    createdAtLabel: input.createdAtLabel.slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const cleanImage = sanitizeEditorialUrl(input.image);
  if (cleanImage) {
    payload.image = cleanImage;
  }
  const cleanImageCaption = (input.imageCaption || "").trim().slice(0, 240);
  if (cleanImageCaption) {
    payload.imageCaption = cleanImageCaption;
  }
  const cleanVideo = sanitizeEditorialUrl(input.video);
  if (cleanVideo) {
    payload.video = cleanVideo;
  }
  const cleanVideoCaption = (input.videoCaption || "").trim().slice(0, 240);
  if (cleanVideoCaption) {
    payload.videoCaption = cleanVideoCaption;
  }
  const cleanMediaImages = sanitizeMediaItems(input.mediaImages, 6);
  if (cleanMediaImages.length > 0) {
    payload.mediaImages = cleanMediaImages;
  }
  const cleanMediaVideos = sanitizeMediaItems(input.mediaVideos, 3);
  if (cleanMediaVideos.length > 0) {
    payload.mediaVideos = cleanMediaVideos;
  }

  await setDoc(doc(db, "essaySubmissions", input.safeId), payload);
  return input.safeId;
}

export async function submitEssayForApproval(input: {
  submitter: StudentProfile;
  orderedByFounder: string;
  title: string;
  subtitle?: string;
  author: string;
  affiliation: string;
  citation?: string;
  subject: Exclude<LegalSubject, "My Readings">;
  column: EditorialColumn;
  featuredTier: "lead" | "featured" | "archive";
  abstract?: string;
  syllabusTakeaway?: string;
  rawText: string;
  image?: string;
  imageCaption?: string;
  video?: string;
  videoCaption?: string;
  mediaImages?: ArticleMediaItem[];
  mediaVideos?: ArticleMediaItem[];
}): Promise<string> {
  const cleanRawText = clampString(input.rawText, "", 60000);
  if (cleanRawText.length < 10) {
    throw new Error("Essay body must be at least 10 characters.");
  }

  const safeId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `essaySubmissions/${safeId}`;
  const createdAtLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const payload = { ...input, safeId, createdAtLabel };

  return executeFirestoreWriteWithSync(
    {
      uid: input.submitter.uid,
      operation: "submitEssayForApproval",
      path,
      label: `Submit essay: ${input.title.slice(0, 36)}`,
      dedupeKey: `sub_essay:${safeId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => submitEssayForApprovalDirect(payload),
    safeId,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

export function subscribeUserEssaySubmissions(
  uid: string,
  onData: (submissions: EssaySubmission[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "essaySubmissions";
  const q = query(
    collection(db, "essaySubmissions"),
    where("submitterUid", "==", uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) =>
          parseEssaySubmissionDoc(d.id, d.data() as Record<string, unknown>)
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAllEssaySubmissions(
  onData: (submissions: EssaySubmission[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "essaySubmissions";
  const q = query(
    collection(db, "essaySubmissions"),
    orderBy("updatedAt", "desc"),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        parseEssaySubmissionDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function approveEssaySubmissionDirect(input: {
  articleId: string;
  publishedDate: string;
  submission: EssaySubmission;
  founderProfile: StudentProfile;
  featuredTierOverride?: "lead" | "featured" | "archive";
  reviewNote?: string;
}): Promise<string> {
  const { articleId, publishedDate, submission, founderProfile } = input;
  const cleanRawText = clampString(submission.rawText, submission.title, 60000);
  const { readTimeMinutes, fallbackAbstract } = parseRawBodyToSections(
    cleanRawText,
    "I. Introduction"
  );
  const finalTier = input.featuredTierOverride ?? submission.featuredTier;
  const founderName = clampString(
    founderProfile.displayName,
    "TJR Founder",
    80
  );

  const articlePayload: Record<string, unknown> = {
    id: articleId,
    authorUid: founderProfile.uid,
    submittedByUid: submission.submitterUid,
    approvedByName: founderName,
    status: "published",
    title: clampString(submission.title, "Untitled Legal Essay", 300),
    subtitle: (submission.subtitle || "").trim().slice(0, 300),
    author: clampString(submission.author, submission.submitterName, 160),
    affiliation: clampString(
      submission.affiliation,
      "TJR Contributor",
      160
    ),
    citation: clampString(
      submission.citation || "TJR Digital Publication",
      "TJR Digital Publication",
      200
    ),
    subject: submission.subject,
    column: submission.column,
    featuredTier: finalTier,
    publishedDate: publishedDate.slice(0, 40),
    readTimeMinutes: Math.max(1, Math.min(180, readTimeMinutes)),
    abstract: clampString(
      submission.abstract || fallbackAbstract,
      fallbackAbstract || "Editorial legal essay.",
      2000
    ),
    syllabusTakeaway: clampString(
      submission.syllabusTakeaway ||
        `Published in ${submission.column} under the order of ${founderName}.`,
      "Editorial essay published in The Juris Review.",
      2000
    ),
    rawText: cleanRawText,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const cleanImage = sanitizeEditorialUrl(submission.image);
  if (cleanImage) {
    articlePayload.image = cleanImage;
  }
  if (submission.imageCaption?.trim()) {
    articlePayload.imageCaption = submission.imageCaption.trim().slice(0, 240);
  }
  const cleanVideo = sanitizeEditorialUrl(submission.video);
  if (cleanVideo) {
    articlePayload.video = cleanVideo;
  }
  if (submission.videoCaption?.trim()) {
    articlePayload.videoCaption = submission.videoCaption.trim().slice(0, 240);
  }
  const cleanMediaImages = sanitizeMediaItems(submission.mediaImages, 6);
  if (cleanMediaImages.length > 0) {
    articlePayload.mediaImages = cleanMediaImages;
  }
  const cleanMediaVideos = sanitizeMediaItems(submission.mediaVideos, 3);
  if (cleanMediaVideos.length > 0) {
    articlePayload.mediaVideos = cleanMediaVideos;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, "publishedArticles", articleId), articlePayload);
  batch.update(doc(db, "essaySubmissions", submission.id), {
    status: "approved",
    featuredTier: finalTier,
    reviewedByUid: founderProfile.uid,
    reviewedByName: founderName,
    reviewNote: clampString(
      input.reviewNote || `Approved and ordered published by ${founderName}.`,
      "Approved by Founder.",
      500
    ),
    publishedArticleId: articleId,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return articleId;
}

export async function approveEssaySubmission(input: {
  submission: EssaySubmission;
  founderProfile: StudentProfile;
  featuredTierOverride?: "lead" | "featured" | "archive";
  reviewNote?: string;
}): Promise<string> {
  const articleId = `essay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `publishedArticles/${articleId}`;
  const publishedDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const payload = { ...input, articleId, publishedDate };

  return executeFirestoreWriteWithSync(
    {
      uid: input.founderProfile.uid,
      operation: "approveEssaySubmission",
      path,
      label: `Approve essay: ${input.submission.title.slice(0, 32)}`,
      dedupeKey: `approve_sub:${input.submission.id}`,
      mergeStrategy: "replace",
      payload,
    },
    () => approveEssaySubmissionDirect(payload),
    articleId,
    (err) => handleFirestoreError(err, OperationType.WRITE, path)
  );
}

async function declineEssaySubmissionDirect(input: {
  submissionId: string;
  founderProfile: StudentProfile;
  reviewNote?: string;
}): Promise<void> {
  const safeId = input.submissionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const founderName = clampString(
    input.founderProfile.displayName,
    "TJR Founder",
    80
  );
  await updateDoc(doc(db, "essaySubmissions", safeId), {
    status: "declined",
    reviewedByUid: input.founderProfile.uid,
    reviewedByName: founderName,
    reviewNote: clampString(
      input.reviewNote || `Returned by ${founderName} for revisions.`,
      "Returned by Founder.",
      500
    ),
    updatedAt: serverTimestamp(),
  });
}

export async function declineEssaySubmission(input: {
  submissionId: string;
  founderProfile: StudentProfile;
  reviewNote?: string;
}): Promise<void> {
  const safeId = input.submissionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `essaySubmissions/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: input.founderProfile.uid,
      operation: "declineEssaySubmission",
      path,
      label: "Return essay submission",
      dedupeKey: `decline_sub:${safeId}`,
      mergeStrategy: "replace",
      payload: input,
    },
    () => declineEssaySubmissionDirect(input),
    undefined,
    (err) => handleFirestoreError(err, OperationType.UPDATE, path)
  );
}

async function deleteEssaySubmissionDirect(submissionId: string): Promise<void> {
  const safeId = submissionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "essaySubmissions", safeId));
}

export async function deleteEssaySubmission(submissionId: string): Promise<void> {
  const safeId = submissionId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `essaySubmissions/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteEssaySubmission",
      path,
      label: "Delete essay submission",
      dedupeKey: `sub_essay:${safeId}`,
      mergeStrategy: "replace",
      payload: { submissionId: safeId },
    },
    () => deleteEssaySubmissionDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

async function executeQueuedSyncEntry(entry: PendingSyncEntry): Promise<void> {
  const p = entry.payload as Record<string, unknown>;
  switch (entry.operation) {
    case "updateUserAccountFields":
      await updateUserAccountFieldsDirect(
        String(p.uid || entry.uid),
        (p.patch ?? {}) as UserAccountPatch
      );
      return;
    case "saveUserNote":
      await saveUserNoteDirect(
        String(p.uid || entry.uid),
        p.note as MarginNote
      );
      return;
    case "deleteUserNote":
      await deleteUserNoteDirect(
        String(p.uid || entry.uid),
        String(p.noteId || "")
      );
      return;
    case "saveUserCustomArticle":
      await saveUserCustomArticleDirect(
        String(p.uid || entry.uid),
        p.article as JournalArticle,
        typeof p.rawTextOverride === "string" ? p.rawTextOverride : undefined
      );
      return;
    case "deleteUserCustomArticle":
      await deleteUserCustomArticleDirect(
        String(p.uid || entry.uid),
        String(p.articleId || "")
      );
      return;
    case "saveUserAiChat":
      await saveUserAiChatDirect(
        String(p.uid || entry.uid),
        p.session as AiChatSession
      );
      return;
    case "deleteUserAiChat":
      await deleteUserAiChatDirect(
        String(p.uid || entry.uid),
        String(p.chatId || "")
      );
      return;
    case "createDiscussionThread":
      await createDiscussionThreadDirect(
        p as Parameters<typeof createDiscussionThreadDirect>[0]
      );
      return;
    case "sendDiscussionReply":
      await sendDiscussionReplyDirect(
        p as Parameters<typeof sendDiscussionReplyDirect>[0]
      );
      return;
    case "deleteDiscussionThread":
      await deleteDiscussionThreadDirect(String(p.discussionId || ""));
      return;
    case "deleteDiscussionMessage":
      await deleteDiscussionMessageDirect(
        String(p.discussionId || ""),
        String(p.messageId || "")
      );
      return;
    case "publishEssay":
      await publishEssayDirect(p as Parameters<typeof publishEssayDirect>[0]);
      return;
    case "submitEssayForApproval":
      await submitEssayForApprovalDirect(
        p as Parameters<typeof submitEssayForApprovalDirect>[0]
      );
      return;
    case "markEssaySharedPlatform":
      await markEssaySharedPlatformDirect(
        String(p.articleId || ""),
        String(p.platformId || "")
      );
      return;
    case "approveEssaySubmission":
      await approveEssaySubmissionDirect(
        p as Parameters<typeof approveEssaySubmissionDirect>[0]
      );
      return;
    case "declineEssaySubmission":
      await declineEssaySubmissionDirect(
        p as Parameters<typeof declineEssaySubmissionDirect>[0]
      );
      return;
    case "deleteEssaySubmission":
      await deleteEssaySubmissionDirect(String(p.submissionId || ""));
      return;
    case "deletePublishedEssay":
      await deletePublishedEssayDirect(String(p.articleId || ""));
      return;
    case "createFounderNotice":
      await createFounderNoticeDirect(
        p as Parameters<typeof createFounderNoticeDirect>[0]
      );
      return;
    case "updateFounderNotice":
      await updateFounderNoticeDirect(
        p as Parameters<typeof updateFounderNoticeDirect>[0]
      );
      return;
    case "deleteFounderNotice":
      await deleteFounderNoticeDirect(String(p.noticeId || ""));
      return;
    case "upsertRoleGrant":
      await upsertRoleGrantDirect(
        p as Parameters<typeof upsertRoleGrantDirect>[0]
      );
      return;
    case "deleteRoleGrant":
      await deleteRoleGrantDirect(String(p.grantId || ""));
      return;
    case "sendPrivateReply":
      await sendPrivateReplyDirect(
        p as Parameters<typeof sendPrivateReplyDirect>[0]
      );
      return;
    case "deletePrivateDiscussion":
      await deletePrivateDiscussionDirect(String(p.chatId || ""));
      return;
    case "deletePrivateMessage":
      await deletePrivateMessageDirect(
        String(p.chatId || ""),
        String(p.messageId || "")
      );
      return;
    case "createChamberRoom":
      await createChamberRoomDirect(
        p as Parameters<typeof createChamberRoomDirect>[0]
      );
      return;
    case "sendChamberReply":
      await sendChamberReplyDirect(
        p as Parameters<typeof sendChamberReplyDirect>[0]
      );
      return;
    case "deleteChamberRoom":
      await deleteChamberRoomDirect(String(p.roomId || ""));
      return;
    case "deleteChamberMessage":
      await deleteChamberMessageDirect(
        String(p.roomId || ""),
        String(p.messageId || "")
      );
      return;
    case "saveUserFlashcard":
      await saveUserFlashcardDirect(
        String(p.uid || entry.uid),
        p.card as Flashcard
      );
      return;
    case "deleteUserFlashcard":
      await deleteUserFlashcardDirect(
        String(p.uid || entry.uid),
        String(p.cardId || "")
      );
      return;
    default:
      return;
  }
}

export function subscribeMemberDirectory(
  onData: (members: MemberDirectoryEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "memberDirectory";
  const q = query(
    collection(db, "memberDirectory"),
    orderBy("updatedAt", "desc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: MemberDirectoryEntry[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        const role: AccountRole =
          data.role === "founder"
            ? "founder"
            : data.role === "member"
              ? "member"
              : "reader";
        const avatarUrl =
          typeof data.avatarUrl === "string" && sanitizeAvatarUrl(data.avatarUrl)
            ? sanitizeAvatarUrl(data.avatarUrl)
            : undefined;
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? "Law Student"),
          lawLevel: String(data.lawLevel ?? "Student"),
          country: String(data.country ?? "Worldwide"),
          role,
          avatarUrl,
          isOnline: Boolean(data.isOnline),
          lastSeenAtMs:
            typeof data.lastSeenAtMs === "number"
              ? data.lastSeenAtMs
              : updatedAtMs,
          updatedAtMs,
        };
      });
      onData(entries);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAllUsersForFounder(
  onData: (users: AppUserDirectoryEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "users";
  // Query without server-side createdAt orderBy so newly registered users appear immediately even before serverTimestamp resolves.
  const q = query(collection(db, "users"), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: AppUserDirectoryEntry[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const createdTs = data.createdAt as Timestamp | undefined;
          const updatedTs = data.updatedAt as Timestamp | undefined;
          const createdAtLabel =
            createdTs && typeof createdTs.toDate === "function"
              ? createdTs.toDate().toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "Just joined";
          const updatedAtMs =
            updatedTs && typeof updatedTs.toMillis === "function"
              ? updatedTs.toMillis()
              : typeof data.lastSeenAtMs === "number"
                ? data.lastSeenAtMs
                : Date.now();
          const role: AccountRole =
            data.role === "founder"
              ? "founder"
              : data.role === "member"
                ? "member"
                : "reader";
          const avatarUrl =
            typeof data.avatarUrl === "string" && sanitizeAvatarUrl(data.avatarUrl)
              ? sanitizeAvatarUrl(data.avatarUrl)
              : undefined;
          return {
            uid: String(data.uid ?? d.id),
            displayName: String(data.displayName ?? "Law Student"),
            email: String(data.email ?? ""),
            lawLevel: String(data.lawLevel ?? "Undergraduate Law / LL.B."),
            country: String(data.country ?? "Worldwide"),
            role,
            avatarUrl,
            isOnline: Boolean(data.isOnline),
            lastSeenAtMs:
              typeof data.lastSeenAtMs === "number"
                ? data.lastSeenAtMs
                : updatedAtMs,
            dailyGoalMinutes:
              typeof data.dailyGoalMinutes === "number"
                ? data.dailyGoalMinutes
                : 30,
            totalStudySeconds:
              typeof data.totalStudySeconds === "number"
                ? Math.max(0, Math.round(data.totalStudySeconds))
                : 0,
            createdAtLabel,
            updatedAtMs,
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(entries);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function getDirectChatId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  return `dm_${sorted[0]}_${sorted[1]}`.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
}

export async function createOrOpenPrivateChat(input: {
  creator: StudentProfile;
  recipients: PrivateDiscussionParticipant[];
  title?: string;
}): Promise<string> {
  const uniqueOthers = input.recipients.filter(
    (r) => r.uid && r.uid !== input.creator.uid
  );
  const dedupedOthers: PrivateDiscussionParticipant[] = [];
  const seen = new Set<string>([input.creator.uid]);
  for (const r of uniqueOthers) {
    if (!seen.has(r.uid)) {
      seen.add(r.uid);
      dedupedOthers.push(r);
    }
  }
  if (dedupedOthers.length === 0) {
    throw new Error("Select at least one member to message privately.");
  }

  const isDm = dedupedOthers.length === 1;
  const chatId = isDm
    ? getDirectChatId(input.creator.uid, dedupedOthers[0].uid)
    : `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const ref = doc(db, "privateDiscussions", chatId);
  if (isDm) {
    try {
      const existing = await getDocFromServer(ref).catch(() => getDoc(ref));
      if (existing.exists()) {
        return chatId;
      }
    } catch {
      // Proceed cleanly to create if missing
    }
  }

  const creatorSummary: Record<string, unknown> = {
    uid: input.creator.uid,
    displayName: clampString(input.creator.displayName, "Law Student", 80),
    track: clampString(input.creator.lawLevel, "LL.B.", 60),
    country: clampString(input.creator.country || "Worldwide", "Worldwide", 60),
  };
  const creatorAvatar = sanitizeAvatarUrl(input.creator.avatarUrl);
  if (creatorAvatar) {
    creatorSummary.avatarUrl = creatorAvatar;
  }

  const othersSummaries = dedupedOthers.slice(0, 249).map((r) => {
    const item: Record<string, unknown> = {
      uid: r.uid,
      displayName: clampString(r.displayName, "Law Student", 80),
      track: clampString(r.track, "LL.B.", 60),
      country: clampString(r.country || "Worldwide", "Worldwide", 60),
    };
    const av = sanitizeAvatarUrl(r.avatarUrl);
    if (av) {
      item.avatarUrl = av;
    }
    return item;
  });

  const participants = [creatorSummary, ...othersSummaries];
  const participantUids = participants
    .map((p) => String(p.uid))
    .slice(0, 250);
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const computedTitle = isDm
    ? `${dedupedOthers[0].displayName}`
    : clampString(
        input.title ||
          `${input.creator.displayName.split(/\s+/)[0]}, ${dedupedOthers
            .map((r) => r.displayName.split(/\s+/)[0])
            .slice(0, 3)
            .join(", ")}`,
        "Private Group",
        160
      );

  try {
    await setDoc(ref, {
      id: chatId,
      kind: isDm ? "dm" : "group",
      title: clampString(computedTitle, "Private Chat", 160),
      ...(isDm
        ? {}
        : {
            adminUids: [input.creator.uid],
            adminsOnly: false,
            editSettingsAdminsOnly: true,
          }),
      creatorUid: input.creator.uid,
      participantUids,
      participants,
      replyCount: 0,
      lastMessagePreview: "",
      createdAtLabel: nowLabel,
      updatedAtLabel: "Just now",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (err) {
    if (isDm) {
      try {
        const checkAfter = await getDocFromServer(ref);
        if (checkAfter.exists()) {
          return chatId;
        }
      } catch {
        // Fall through to error handler
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `privateDiscussions/${chatId}`);
  }
}

export function subscribePrivateDiscussions(
  uid: string,
  onData: (chats: PrivateDiscussionThread[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "privateDiscussions";
  const q = query(
    collection(db, "privateDiscussions"),
    where("participantUids", "array-contains", uid),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const chats: PrivateDiscussionThread[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.updatedAt as Timestamp | undefined;
          const updatedAtMs =
            ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
          const rawParticipants = Array.isArray(data.participants)
            ? (data.participants as Array<Record<string, unknown>>).map((p) => ({
                uid: String(p.uid ?? ""),
                displayName: String(p.displayName ?? "Law Student"),
                track: String(p.track ?? "Student"),
                country: String(p.country ?? "Worldwide"),
                ...(typeof p.avatarUrl === "string" && sanitizeAvatarUrl(p.avatarUrl)
                  ? { avatarUrl: sanitizeAvatarUrl(p.avatarUrl) }
                  : {}),
              }))
            : [];
          return {
            id: String(data.id ?? d.id),
            kind: data.kind === "group" ? ("group" as const) : ("dm" as const),
            title: String(data.title ?? "Private Chat"),
            ...(typeof data.description === "string" && data.description.trim()
              ? { description: data.description }
              : {}),
            ...(typeof data.avatarUrl === "string" && sanitizeAvatarUrl(data.avatarUrl)
              ? { avatarUrl: sanitizeAvatarUrl(data.avatarUrl) }
              : {}),
            creatorUid: String(data.creatorUid ?? ""),
            ...(Array.isArray(data.adminUids)
              ? {
                  adminUids: (data.adminUids as unknown[]).filter(
                    (u): u is string => typeof u === "string" && u.length > 0
                  ),
                }
              : {}),
            adminsOnly: Boolean(data.adminsOnly),
            editSettingsAdminsOnly:
              typeof data.editSettingsAdminsOnly === "boolean"
                ? data.editSettingsAdminsOnly
                : true,
            participantUids: Array.isArray(data.participantUids)
              ? (data.participantUids as string[])
              : [],
            participants: rawParticipants,
            replyCount:
              typeof data.replyCount === "number" ? data.replyCount : 0,
            lastMessagePreview: String(data.lastMessagePreview ?? ""),
            pinnedMessage: parsePinnedMessage(data.pinnedMessage),
            createdAtLabel: String(data.createdAtLabel ?? "Recent"),
            updatedAtLabel: String(data.updatedAtLabel ?? "Recent"),
            updatedAtMs,
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(chats);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribePrivateMessages(
  chatId: string,
  onData: (messages: DiscussionMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `privateDiscussions/${safeId}/messages`;
  const q = query(
    collection(db, "privateDiscussions", safeId, "messages"),
    orderBy("createdAt", "asc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DiscussionMessage[] = snapshot.docs.map((d) =>
        parseRoomMessageDoc({ id: d.id, data: () => d.data() as Record<string, unknown> }, safeId)
      );
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function sendPrivateReplyDirect(input: {
  safeChatId: string;
  msgId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
  nowLabel: string;
}): Promise<void> {
  const { safeChatId, msgId, nowLabel } = input;
  const cleanAttachments = sanitizeAttachmentsForFirestore(input.attachments);

  const trimmedBody = input.body.trim().slice(0, 4000);
  const cleanBody =
    trimmedBody || (cleanAttachments.length > 0 ? "" : "Message");
  const attachmentLabel = formatAttachmentPreviewLabel(cleanAttachments, "file");
  const isViewOnce = input.viewOnce === true;
  const previewText = isViewOnce
    ? cleanAttachments.length > 0
      ? attachmentLabel
      : "[View-once message]"
    : cleanBody || attachmentLabel;
  const preview = clampString(
    `${input.sender.displayName.split(/\s+/)[0]}: ${previewText}`,
    previewText,
    240
  );

  const threadRef = doc(db, "privateDiscussions", safeChatId);
  const batch = writeBatch(db);
  const msgRef = doc(db, "privateDiscussions", safeChatId, "messages", msgId);
  const msgPayload: Record<string, unknown> = {
    id: msgId,
    discussionId: safeChatId,
    senderUid: input.sender.uid,
    senderName: clampString(input.sender.displayName, "Law Student", 80),
    senderTrack: clampString(input.sender.lawLevel, "LL.B.", 60),
    senderCountry: clampString(input.sender.country || "Worldwide", "Worldwide", 60),
    body: cleanBody,
    readBy: [input.sender.uid],
    createdAtLabel: nowLabel,
    createdAt: serverTimestamp(),
  };
  if (cleanAttachments.length > 0) {
    msgPayload.attachments = cleanAttachments;
  }
  const cleanReply = sanitizeReplyTo(input.replyTo);
  if (cleanReply) {
    msgPayload.replyTo = cleanReply;
  }
  if (input.forwarded) {
    msgPayload.forwarded = true;
  }
  if (isViewOnce) {
    msgPayload.viewOnce = true;
  }
  if (
    input.stance === "perspective" ||
    input.stance === "counterpoint" ||
    input.stance === "question"
  ) {
    msgPayload.stance = input.stance;
  }

  batch.set(msgRef, msgPayload);
  batch.update(threadRef, {
    replyCount: increment(1),
    lastMessagePreview: preview,
    updatedAtLabel: nowLabel,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function sendPrivateReply(input: {
  chatId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
}): Promise<void> {
  const safeChatId = input.chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const msgId = `pmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `privateDiscussions/${safeChatId}/messages/${msgId}`;
  const nowLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const payload = {
    safeChatId,
    msgId,
    sender: input.sender,
    body: input.body,
    attachments: input.attachments,
    replyTo: input.replyTo,
    forwarded: input.forwarded,
    viewOnce: input.viewOnce,
    stance: input.stance,
    nowLabel,
  };

  return executeFirestoreWriteWithSync(
    {
      uid: input.sender.uid,
      operation: "sendPrivateReply",
      path,
      label: "Send private message",
      dedupeKey: `priv_msg:${safeChatId}:${msgId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => sendPrivateReplyDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function deletePrivateDiscussionDirect(chatId: string): Promise<void> {
  const safeId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "privateDiscussions", safeId));
}

export async function deletePrivateDiscussion(chatId: string): Promise<void> {
  const safeId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `privateDiscussions/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deletePrivateDiscussion",
      path,
      label: "Delete private chat",
      dedupeKey: `priv:${safeId}`,
      mergeStrategy: "replace",
      payload: { chatId: safeId },
    },
    () => deletePrivateDiscussionDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

async function deletePrivateMessageDirect(
  chatId: string,
  messageId: string
): Promise<void> {
  const safeChatId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "privateDiscussions", safeChatId, "messages", safeMsgId));
}

export async function deletePrivateMessage(
  chatId: string,
  messageId: string
): Promise<void> {
  const safeChatId = chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `privateDiscussions/${safeChatId}/messages/${safeMsgId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deletePrivateMessage",
      path,
      label: "Delete private message",
      dedupeKey: `priv_msg:${safeChatId}:${safeMsgId}`,
      mergeStrategy: "replace",
      payload: { chatId: safeChatId, messageId: safeMsgId },
    },
    () => deletePrivateMessageDirect(safeChatId, safeMsgId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

// ---------- Exclusive Founders & Members Private Chamber ----------

export const DEFAULT_CHAMBER_ROOM_ID = "founders-members-chamber";

export function subscribeChamberRooms(
  onData: (rooms: ChamberRoomThread[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = "chamberRooms";
  const q = query(
    collection(db, "chamberRooms"),
    orderBy("updatedAt", "desc"),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rooms: ChamberRoomThread[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          title: String(data.title ?? "Founders & Members Chamber"),
          description: String(
            data.description ??
              "Confidential editorial room reserved for confirmed Founders & Members."
          ),
          ...(typeof data.avatarUrl === "string" && sanitizeAvatarUrl(data.avatarUrl)
            ? { avatarUrl: sanitizeAvatarUrl(data.avatarUrl) }
            : {}),
          creatorUid: String(data.creatorUid ?? ""),
          creatorName: String(data.creatorName ?? "Editorial Chamber"),
          ...(Array.isArray(data.adminUids)
            ? {
                adminUids: (data.adminUids as unknown[]).filter(
                  (u): u is string => typeof u === "string" && u.length > 0
                ),
              }
            : {}),
          adminsOnly: Boolean(data.adminsOnly),
          editSettingsAdminsOnly:
            typeof data.editSettingsAdminsOnly === "boolean"
              ? data.editSettingsAdminsOnly
              : true,
          ...(Array.isArray(data.participantUids)
            ? {
                participantUids: (data.participantUids as unknown[]).filter(
                  (u): u is string => typeof u === "string" && u.length > 0
                ),
              }
            : {}),
          ...(Array.isArray(data.participants)
            ? {
                participants: (data.participants as unknown[]).map((p) => {
                  const obj = p as Record<string, unknown>;
                  return {
                    uid: String(obj.uid ?? ""),
                    displayName: String(obj.displayName ?? "Member"),
                    track: String(obj.track ?? "LL.B."),
                    country: String(obj.country ?? "Worldwide"),
                    ...(typeof obj.avatarUrl === "string" ? { avatarUrl: obj.avatarUrl } : {}),
                  };
                }),
              }
            : {}),
          replyCount: typeof data.replyCount === "number" ? data.replyCount : 0,
          lastMessagePreview: String(data.lastMessagePreview ?? ""),
          pinnedMessage: parsePinnedMessage(data.pinnedMessage),
          createdAtLabel: String(data.createdAtLabel ?? "Standing Room"),
          updatedAtLabel: String(data.updatedAtLabel ?? "Active"),
          updatedAtMs,
        };
      });
      onData(rooms);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function ensureDefaultChamberRoom(
  profile: StudentProfile
): Promise<void> {
  if (profile.role !== "founder" && profile.role !== "member") {
    return;
  }
  const ref = doc(db, "chamberRooms", DEFAULT_CHAMBER_ROOM_ID);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    const creatorAv = sanitizeAvatarUrl(profile.avatarUrl);
    const creatorParticipant = {
      uid: profile.uid,
      displayName: clampString(profile.displayName, "Founding Member", 80),
      track: clampString(profile.lawLevel, "LL.B.", 60),
      country: clampString(profile.country || "Worldwide", "Worldwide", 60),
      ...(creatorAv ? { avatarUrl: creatorAv } : {}),
    };
    await setDoc(ref, {
      id: DEFAULT_CHAMBER_ROOM_ID,
      title: "Founders & Members Chamber",
      description:
        "Confidential discussion group shared exclusively by verified Members and Founders. Hidden from general reader accounts.",
      creatorUid: profile.uid,
      creatorName: clampString(profile.displayName, "Founding Member", 80),
      adminUids: [profile.uid],
      participantUids: [profile.uid],
      participants: [creatorParticipant],
      adminsOnly: false,
      editSettingsAdminsOnly: true,
      replyCount: 0,
      lastMessagePreview: "",
      createdAtLabel: "Standing Room",
      updatedAtLabel: "Active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if concurrently initialized by another Member/Founder
  }
}

async function createChamberRoomDirect(input: {
  roomId: string;
  creator: StudentProfile;
  title: string;
  description: string;
  nowLabel: string;
  initialParticipants?: PrivateDiscussionParticipant[];
}): Promise<void> {
  const { roomId, creator, title, description, nowLabel, initialParticipants } = input;
  const ref = doc(db, "chamberRooms", roomId);
  const creatorAv = sanitizeAvatarUrl(creator.avatarUrl);
  const creatorParticipant: Record<string, unknown> = {
    uid: creator.uid,
    displayName: clampString(creator.displayName, "Chamber Member", 80),
    track: clampString(creator.lawLevel, "LL.B.", 60),
    country: clampString(creator.country || "Worldwide", "Worldwide", 60),
    ...(creatorAv ? { avatarUrl: creatorAv } : {}),
  };

  const mergedMap = new Map<string, Record<string, unknown>>();
  mergedMap.set(creator.uid, creatorParticipant);

  if (Array.isArray(initialParticipants)) {
    for (const m of initialParticipants) {
      if (m.uid && !mergedMap.has(m.uid) && mergedMap.size < 250) {
        const entry: Record<string, unknown> = {
          uid: m.uid,
          displayName: clampString(m.displayName, "Chamber Member", 80),
          track: clampString(m.track, "LL.B.", 60),
          country: clampString(m.country || "Worldwide", "Worldwide", 60),
        };
        const av = sanitizeAvatarUrl(m.avatarUrl);
        if (av) entry.avatarUrl = av;
        mergedMap.set(m.uid, entry);
      }
    }
  }

  const allParticipants = Array.from(mergedMap.values());
  const allParticipantUids = allParticipants.map((p) => String(p.uid));

  await setDoc(ref, {
    id: roomId,
    title: clampString(title, "Chamber Group", 160),
    description: description.trim().slice(0, 500),
    creatorUid: creator.uid,
    creatorName: clampString(creator.displayName, "Chamber Member", 80),
    adminUids: [creator.uid],
    participantUids: allParticipantUids,
    participants: allParticipants,
    adminsOnly: false,
    editSettingsAdminsOnly: true,
    replyCount: 0,
    lastMessagePreview: "",
    createdAtLabel: nowLabel,
    updatedAtLabel: "Just now",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createChamberRoom(input: {
  creator: StudentProfile;
  title: string;
  description?: string;
  initialParticipants?: PrivateDiscussionParticipant[];
}): Promise<ChamberRoomThread> {
  const roomId = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `chamberRooms/${roomId}`;
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const payload = {
    roomId,
    creator: input.creator,
    title: input.title,
    description:
      input.description?.trim() ||
      "Private group thread for verified Members & Founders.",
    nowLabel,
    initialParticipants: input.initialParticipants,
  };
  const creatorParticipant: PrivateDiscussionParticipant = {
    uid: input.creator.uid,
    displayName: input.creator.displayName,
    track: input.creator.lawLevel || "LL.B.",
    country: input.creator.country || "Worldwide",
    ...(input.creator.avatarUrl ? { avatarUrl: input.creator.avatarUrl } : {}),
  };

  const optimisticMap = new Map<string, PrivateDiscussionParticipant>();
  optimisticMap.set(input.creator.uid, creatorParticipant);
  if (Array.isArray(input.initialParticipants)) {
    for (const m of input.initialParticipants) {
      if (m.uid && !optimisticMap.has(m.uid)) {
        optimisticMap.set(m.uid, m);
      }
    }
  }
  const optimisticParticipants = Array.from(optimisticMap.values());
  const optimisticUids = optimisticParticipants.map((p) => p.uid);

  const optimistic: ChamberRoomThread = {
    id: roomId,
    title: clampString(input.title, "Chamber Group", 160),
    description: payload.description,
    creatorUid: input.creator.uid,
    creatorName: clampString(input.creator.displayName, "Chamber Member", 80),
    adminUids: [input.creator.uid],
    participantUids: optimisticUids,
    participants: optimisticParticipants,
    replyCount: 0,
    lastMessagePreview: "",
    createdAtLabel: nowLabel,
    updatedAtLabel: "Queued",
    updatedAtMs: Date.now(),
  };

  await executeFirestoreWriteWithSync(
    {
      uid: input.creator.uid,
      operation: "createChamberRoom",
      path,
      label: `Create chamber room "${input.title.slice(0, 28)}"`,
      dedupeKey: `chamber:${roomId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => createChamberRoomDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
  return optimistic;
}

export async function removeParticipantFromChamberRoom(input: {
  roomId: string;
  targetUid: string;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "chamberRooms", safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Chamber room not found.");
    const data = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(data.participants)
      ? (data.participants as Array<Record<string, unknown>>)
      : [];
    const nextParticipants = existingList.filter((p) => p.uid !== input.targetUid);
    const nextUids = nextParticipants.map((p) => String(p.uid));
    const nextAdminUids = Array.isArray(data.adminUids)
      ? (data.adminUids as string[]).filter((u) => u !== input.targetUid)
      : [];
    await updateDoc(ref, {
      participantUids: nextUids,
      participants: nextParticipants,
      adminUids: nextAdminUids,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chamberRooms/${safeId}`);
  }
}

export async function addParticipantsToChamberRoom(input: {
  roomId: string;
  membersToAdd: PrivateDiscussionParticipant[];
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "chamberRooms", safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Chamber room not found.");
    const data = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(data.participants)
      ? (data.participants as Array<Record<string, unknown>>)
      : [];
    const mergedMap = new Map<string, Record<string, unknown>>();
    for (const p of existingList) {
      if (typeof p.uid === "string" && p.uid) {
        mergedMap.set(p.uid, p);
      }
    }
    for (const m of input.membersToAdd) {
      if (m.uid && !mergedMap.has(m.uid) && mergedMap.size < 250) {
        const entry: Record<string, unknown> = {
          uid: m.uid,
          displayName: clampString(m.displayName, "Chamber Member", 80),
          track: clampString(m.track, "LL.B.", 60),
          country: clampString(m.country || "Worldwide", "Worldwide", 60),
        };
        const av = sanitizeAvatarUrl(m.avatarUrl);
        if (av) entry.avatarUrl = av;
        mergedMap.set(m.uid, entry);
      }
    }
    const nextParticipants = Array.from(mergedMap.values()).slice(0, 250);
    const nextUids = nextParticipants.map((p) => String(p.uid));
    await updateDoc(ref, {
      participantUids: nextUids,
      participants: nextParticipants,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chamberRooms/${safeId}`);
  }
}

export function subscribeChamberMessages(
  roomId: string,
  onData: (messages: DiscussionMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `chamberRooms/${safeId}/messages`;
  const q = query(
    collection(db, "chamberRooms", safeId, "messages"),
    orderBy("createdAt", "asc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DiscussionMessage[] = snapshot.docs.map((d) =>
        parseRoomMessageDoc(
          { id: d.id, data: () => d.data() as Record<string, unknown> },
          safeId,
          "Member",
          "Member"
        )
      );
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function sendChamberReplyDirect(input: {
  safeRoomId: string;
  msgId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
  nowLabel: string;
}): Promise<void> {
  const { safeRoomId, msgId, nowLabel } = input;
  const cleanAttachments = sanitizeAttachmentsForFirestore(input.attachments);

  const trimmedBody = input.body.trim().slice(0, 4000);
  const cleanBody =
    trimmedBody || (cleanAttachments.length > 0 ? "" : "Message");
  const attachmentLabel = formatAttachmentPreviewLabel(cleanAttachments, "file");
  const isViewOnce = input.viewOnce === true;
  const previewText = isViewOnce
    ? cleanAttachments.length > 0
      ? attachmentLabel
      : "[View-once message]"
    : cleanBody || attachmentLabel;
  const preview = clampString(
    `${input.sender.displayName.split(/\s+/)[0]}: ${previewText}`,
    previewText,
    240
  );

  const threadRef = doc(db, "chamberRooms", safeRoomId);
  const batch = writeBatch(db);
  const msgRef = doc(db, "chamberRooms", safeRoomId, "messages", msgId);
  const msgPayload: Record<string, unknown> = {
    id: msgId,
    discussionId: safeRoomId,
    senderUid: input.sender.uid,
    senderName: clampString(input.sender.displayName, "Member", 80),
    senderTrack: clampString(input.sender.lawLevel, "Member", 60),
    senderCountry: clampString(input.sender.country || "Worldwide", "Worldwide", 60),
    body: cleanBody,
    readBy: [input.sender.uid],
    createdAtLabel: nowLabel,
    createdAt: serverTimestamp(),
  };
  if (cleanAttachments.length > 0) {
    msgPayload.attachments = cleanAttachments;
  }
  const cleanReply = sanitizeReplyTo(input.replyTo);
  if (cleanReply) {
    msgPayload.replyTo = cleanReply;
  }
  if (input.forwarded) {
    msgPayload.forwarded = true;
  }
  if (isViewOnce) {
    msgPayload.viewOnce = true;
  }
  if (
    input.stance === "perspective" ||
    input.stance === "counterpoint" ||
    input.stance === "question"
  ) {
    msgPayload.stance = input.stance;
  }

  batch.set(msgRef, msgPayload);
  batch.update(threadRef, {
    replyCount: increment(1),
    lastMessagePreview: preview,
    updatedAtLabel: nowLabel,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function sendChamberReply(input: {
  roomId: string;
  sender: StudentProfile;
  body: string;
  attachments?: DiscussionAttachment[];
  replyTo?: DiscussionReplyPreview;
  forwarded?: boolean;
  viewOnce?: boolean;
  stance?: DiscussionReplyStance;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const msgId = `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `chamberRooms/${safeRoomId}/messages/${msgId}`;
  const nowLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const payload = {
    safeRoomId,
    msgId,
    sender: input.sender,
    body: input.body,
    attachments: input.attachments,
    replyTo: input.replyTo,
    forwarded: input.forwarded,
    viewOnce: input.viewOnce,
    stance: input.stance,
    nowLabel,
  };

  return executeFirestoreWriteWithSync(
    {
      uid: input.sender.uid,
      operation: "sendChamberReply",
      path,
      label: "Send chamber message",
      dedupeKey: `chamber_msg:${safeRoomId}:${msgId}`,
      mergeStrategy: "replace",
      payload,
    },
    () => sendChamberReplyDirect(payload),
    undefined,
    (err) => handleFirestoreError(err, OperationType.CREATE, path)
  );
}

async function deleteChamberRoomDirect(roomId: string): Promise<void> {
  const safeId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "chamberRooms", safeId));
}

export async function deleteChamberRoom(roomId: string): Promise<void> {
  const safeId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `chamberRooms/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteChamberRoom",
      path,
      label: "Delete chamber room",
      dedupeKey: `chamber:${safeId}`,
      mergeStrategy: "replace",
      payload: { roomId: safeId },
    },
    () => deleteChamberRoomDirect(safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

async function deleteChamberMessageDirect(
  roomId: string,
  messageId: string
): Promise<void> {
  const safeRoomId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "chamberRooms", safeRoomId, "messages", safeMsgId));
}

export async function deleteChamberMessage(
  roomId: string,
  messageId: string
): Promise<void> {
  const safeRoomId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `chamberRooms/${safeRoomId}/messages/${safeMsgId}`;
  return executeFirestoreWriteWithSync(
    {
      uid: auth.currentUser?.uid ?? "",
      operation: "deleteChamberMessage",
      path,
      label: "Delete chamber message",
      dedupeKey: `chamber_msg:${safeRoomId}:${safeMsgId}`,
      mergeStrategy: "replace",
      payload: { roomId: safeRoomId, messageId: safeMsgId },
    },
    () => deleteChamberMessageDirect(safeRoomId, safeMsgId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

function resolveRoomCollectionName(kind: "public" | "private" | "chamber"): string {
  return kind === "private"
    ? "privateDiscussions"
    : kind === "chamber"
      ? "chamberRooms"
      : "discussions";
}

export async function updateDiscussionRoomTitle(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  title: string;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const cleanTitle = clampString(input.title, "Discussion", 160);
  const collectionName = resolveRoomCollectionName(input.kind);
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      title: cleanTitle,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function editRoomMessage(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  body: string;
}): Promise<void> {
  if (!auth.currentUser) {
    throw new Error("Please sign in to edit your message.");
  }
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const cleanBody = input.body.trim().slice(0, 4000);
  if (!cleanBody) {
    throw new Error("Message cannot be empty.");
  }
  const editedAtLabel = new Date()
    .toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })
    .slice(0, 40);
  try {
    await updateDoc(doc(db, collectionName, safeRoomId, "messages", safeMsgId), {
      body: cleanBody,
      edited: true,
      editedAtLabel,
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${collectionName}/${safeRoomId}/messages/${safeMsgId}`
    );
  }
}

export async function editRoomPoll(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  pollMeta: DiscussionAttachmentPollMeta;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const cleanPollAttachments = sanitizeAttachmentsForFirestore([
    {
      id: input.pollMeta.id || safeMsgId,
      name: input.pollMeta.question,
      mimeType: "application/vnd.tjr.poll+json",
      size: 0,
      kind: "poll",
      url: `poll://${input.pollMeta.id || safeMsgId}`,
      pollMeta: input.pollMeta,
    },
  ]);
  const editedAtLabel = new Date()
    .toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })
    .slice(0, 40);
  try {
    await updateDoc(doc(db, collectionName, safeRoomId, "messages", safeMsgId), {
      body: "",
      attachments: cleanPollAttachments,
      edited: true,
      editedAtLabel,
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${collectionName}/${safeRoomId}/messages/${safeMsgId}`
    );
  }
}

export async function hideMessageForMe(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  uid: string;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const ref = doc(db, collectionName, safeRoomId, "messages", safeMsgId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const existing = Array.isArray(data.hiddenForUids)
      ? (data.hiddenForUids as unknown[]).filter((u): u is string => typeof u === "string")
      : [];
    const next = Array.from(new Set([...existing, input.uid])).slice(0, 300);
    await updateDoc(ref, { hiddenForUids: next });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${collectionName}/${safeRoomId}/messages/${safeMsgId}`
    );
  }
}

export async function toggleMessageReaction(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  uid: string;
  emoji: string;
  exclusivePoll?: boolean;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const ref = doc(db, collectionName, safeRoomId, "messages", safeMsgId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const raw =
      data.reactions && typeof data.reactions === "object" && !Array.isArray(data.reactions)
        ? (data.reactions as Record<string, unknown>)
        : {};
    const nextReactions: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v)) {
        const clean = v.filter((u): u is string => typeof u === "string" && u.length > 0);
        if (clean.length > 0) nextReactions[k] = clean;
      }
    }
    const curr = nextReactions[input.emoji] ?? [];
    const alreadyInTarget = curr.includes(input.uid);
    if (input.exclusivePoll && input.emoji.startsWith("__poll_")) {
      for (const key of Object.keys(nextReactions)) {
        if (key.startsWith("__poll_") && key !== input.emoji) {
          const filteredOther = nextReactions[key].filter((u) => u !== input.uid);
          if (filteredOther.length > 0) {
            nextReactions[key] = filteredOther;
          } else {
            delete nextReactions[key];
          }
        }
      }
    }
    if (alreadyInTarget) {
      const filtered = curr.filter((u) => u !== input.uid);
      if (filtered.length > 0) {
        nextReactions[input.emoji] = filtered;
      } else {
        delete nextReactions[input.emoji];
      }
    } else if (Object.keys(nextReactions).length < 16 || nextReactions[input.emoji]) {
      nextReactions[input.emoji] = Array.from(new Set([...curr, input.uid])).slice(0, 300);
    }
    await updateDoc(ref, { reactions: nextReactions });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${collectionName}/${safeRoomId}/messages/${safeMsgId}`
    );
  }
}

export async function toggleMessageStar(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  uid: string;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const ref = doc(db, collectionName, safeRoomId, "messages", safeMsgId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const existing = Array.isArray(data.starredByUids)
      ? (data.starredByUids as unknown[]).filter((u): u is string => typeof u === "string")
      : [];
    const next = existing.includes(input.uid)
      ? existing.filter((u) => u !== input.uid)
      : Array.from(new Set([...existing, input.uid])).slice(0, 300);
    await updateDoc(ref, { starredByUids: next });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${collectionName}/${safeRoomId}/messages/${safeMsgId}`
    );
  }
}

export async function markRoomMessagesAsRead(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageIds: string[];
  uid: string;
}): Promise<void> {
  if (!input.messageIds || input.messageIds.length === 0) return;
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const targets = input.messageIds.slice(0, 20);
  await Promise.all(
    targets.map(async (msgId) => {
      const safeMsgId = msgId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
      const ref = doc(db, collectionName, safeRoomId, "messages", safeMsgId);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const existing = Array.isArray(data.readBy)
          ? (data.readBy as unknown[]).filter((u): u is string => typeof u === "string")
          : [];
        if (!existing.includes(input.uid)) {
          await updateDoc(ref, {
            readBy: Array.from(new Set([...existing, input.uid])).slice(0, 300),
          });
        }
      } catch {
        // Silent catch for read receipt synchronization
      }
    })
  );
}

export async function setPinnedRoomMessage(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  pinnedMessage: DiscussionPinnedMessage | null;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  const cleanPinned = input.pinnedMessage
    ? {
        id: String(input.pinnedMessage.id).slice(0, 128),
        senderName: clampString(input.pinnedMessage.senderName, "Member", 80),
        preview: String(input.pinnedMessage.preview || "Pinned message").slice(0, 240),
        ...(input.pinnedMessage.durationLabel
          ? { durationLabel: input.pinnedMessage.durationLabel }
          : {}),
        ...(input.pinnedMessage.expiresAtMs === null
          ? { expiresAtMs: null }
          : typeof input.pinnedMessage.expiresAtMs === "number" &&
              Number.isFinite(input.pinnedMessage.expiresAtMs) &&
              input.pinnedMessage.expiresAtMs >= 0
            ? { expiresAtMs: Math.round(input.pinnedMessage.expiresAtMs) }
            : {}),
      }
    : null;
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      pinnedMessage: cleanPinned,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function addParticipantsToPrivateGroup(input: {
  chatId: string;
  membersToAdd: PrivateDiscussionParticipant[];
}): Promise<void> {
  const safeId = input.chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "privateDiscussions", safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Group chat not found.");
    const data = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(data.participants)
      ? (data.participants as Array<Record<string, unknown>>)
      : [];
    const mergedMap = new Map<string, Record<string, unknown>>();
    for (const p of existingList) {
      if (typeof p.uid === "string" && p.uid) {
        mergedMap.set(p.uid, p);
      }
    }
    for (const m of input.membersToAdd) {
      if (m.uid && !mergedMap.has(m.uid) && mergedMap.size < 250) {
        const entry: Record<string, unknown> = {
          uid: m.uid,
          displayName: clampString(m.displayName, "Law Student", 80),
          track: clampString(m.track, "LL.B.", 60),
          country: clampString(m.country || "Worldwide", "Worldwide", 60),
        };
        const av = sanitizeAvatarUrl(m.avatarUrl);
        if (av) entry.avatarUrl = av;
        mergedMap.set(m.uid, entry);
      }
    }
    const nextParticipants = Array.from(mergedMap.values()).slice(0, 250);
    const nextUids = nextParticipants.map((p) => String(p.uid));
    await updateDoc(ref, {
      participantUids: nextUids,
      participants: nextParticipants,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `privateDiscussions/${safeId}`);
  }
}

export async function leavePrivateGroup(input: {
  chatId: string;
  uid: string;
}): Promise<"left" | "deleted"> {
  const safeId = input.chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "privateDiscussions", safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return "deleted";
    const data = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(data.participants)
      ? (data.participants as Array<Record<string, unknown>>)
      : [];
    const nextParticipants = existingList.filter((p) => p.uid !== input.uid);
    const nextUids = nextParticipants.map((p) => String(p.uid)).filter(Boolean);
    if (nextUids.length < 2) {
      await deleteDoc(ref);
      return "deleted";
    }
    const existingAdmins = Array.isArray(data.adminUids)
      ? (data.adminUids as unknown[]).filter(
          (u): u is string => typeof u === "string" && u.length > 0
        )
      : data.creatorUid
        ? [String(data.creatorUid)]
        : [];
    const nextAdmins = existingAdmins.filter(
      (u) => u !== input.uid && nextUids.includes(u)
    );
    if (nextAdmins.length === 0 && nextUids.length > 0) {
      nextAdmins.push(nextUids[0]);
    }
    await updateDoc(ref, {
      participantUids: nextUids,
      participants: nextParticipants,
      adminUids: nextAdmins.slice(0, 250),
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
    return "left";
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `privateDiscussions/${safeId}`);
  }
}

export async function toggleRoomAdmin(input: {
  kind: "private" | "chamber";
  roomId: string;
  targetUid: string;
  makeAdmin: boolean;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = input.kind === "private" ? "privateDiscussions" : "chamberRooms";
  const ref = doc(db, collectionName, safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Room not found.");
    const data = snap.data() as Record<string, unknown>;
    const existingAdmins = Array.isArray(data.adminUids)
      ? (data.adminUids as unknown[]).filter(
          (u): u is string => typeof u === "string" && u.length > 0
        )
      : data.creatorUid
        ? [String(data.creatorUid)]
        : [];
    const nextAdmins = input.makeAdmin
      ? Array.from(new Set([...existingAdmins, input.targetUid])).slice(0, 250)
      : existingAdmins.filter((u) => u !== input.targetUid);
    await updateDoc(ref, {
      adminUids: nextAdmins,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function removeParticipantFromPrivateGroup(input: {
  chatId: string;
  targetUid: string;
}): Promise<void> {
  const safeId = input.chatId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "privateDiscussions", safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Group chat not found.");
    const data = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(data.participants)
      ? (data.participants as Array<Record<string, unknown>>)
      : [];
    const nextParticipants = existingList.filter((p) => p.uid !== input.targetUid);
    const nextUids = nextParticipants.map((p) => String(p.uid)).filter(Boolean);
    if (nextUids.length < 2) {
      throw new Error(
        "A private group requires at least 2 participants. Delete the group instead."
      );
    }
    const existingAdmins = Array.isArray(data.adminUids)
      ? (data.adminUids as unknown[]).filter(
          (u): u is string => typeof u === "string" && u.length > 0
        )
      : data.creatorUid
        ? [String(data.creatorUid)]
        : [];
    const nextAdmins = existingAdmins.filter(
      (u) => u !== input.targetUid && nextUids.includes(u)
    );
    await updateDoc(ref, {
      participantUids: nextUids,
      participants: nextParticipants,
      adminUids: nextAdmins.slice(0, 250),
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("A private group requires at least 2 participants")
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `privateDiscussions/${safeId}`);
  }
}

export async function toggleRoomAdminsOnly(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  adminsOnly: boolean;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      adminsOnly: Boolean(input.adminsOnly),
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function toggleRoomEditSettingsAdminsOnly(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  editSettingsAdminsOnly: boolean;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = resolveRoomCollectionName(input.kind);
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      editSettingsAdminsOnly: Boolean(input.editSettingsAdminsOnly),
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function updateRoomDetails(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  title: string;
  description?: string;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const rawTitle = clampString(input.title, "Discussion", 160);
  const cleanTitle =
    input.kind === "public" && rawTitle.length < 3
      ? `${rawTitle} Room`.slice(0, 160)
      : rawTitle;
  const collectionName = resolveRoomCollectionName(input.kind);
  const patch: Record<string, unknown> = {
    title: cleanTitle,
    updatedAtLabel: "Just now",
    updatedAt: serverTimestamp(),
  };
  if (typeof input.description === "string") {
    if (input.kind === "public") {
      const cleanBody = input.description.trim().slice(0, 4000);
      if (cleanBody) patch.body = cleanBody;
    } else {
      patch.description = input.description.trim().slice(0, 500);
    }
  }
  try {
    await updateDoc(doc(db, collectionName, safeId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export async function updateRoomAvatar(input: {
  kind: "private" | "chamber";
  roomId: string;
  avatarUrl: string;
}): Promise<void> {
  const safeId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const collectionName = input.kind === "private" ? "privateDiscussions" : "chamberRooms";
  const cleanAvatar = sanitizeAvatarUrl(input.avatarUrl);
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      avatarUrl: cleanAvatar,
      updatedAtLabel: "Just now",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${safeId}`);
  }
}

export function subscribeUserFlashcards(
  uid: string,
  onData: (cards: Flashcard[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/flashcards`;
  const q = query(
    collection(db, "users", uid, "flashcards"),
    orderBy("updatedAt", "desc"),
    limit(400)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Flashcard[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.updatedAt as Timestamp | undefined;
        const updatedAtMs =
          ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
        return {
          id: String(data.id ?? d.id),
          term: String(data.term ?? ""),
          definition: String(data.definition ?? ""),
          example:
            typeof data.example === "string" && data.example.trim()
              ? data.example
              : undefined,
          articleId:
            typeof data.articleId === "string" && data.articleId.trim()
              ? data.articleId
              : undefined,
          articleTitle:
            typeof data.articleTitle === "string" && data.articleTitle.trim()
              ? data.articleTitle
              : undefined,
          subject: String(data.subject ?? "General Law"),
          timesReviewed:
            typeof data.timesReviewed === "number"
              ? Math.max(0, Math.round(data.timesReviewed))
              : 0,
          timesCorrect:
            typeof data.timesCorrect === "number"
              ? Math.max(0, Math.round(data.timesCorrect))
              : 0,
          mastered: Boolean(data.mastered),
          createdAt: String(data.createdAtLabel ?? "Saved"),
          updatedAtMs,
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

async function saveUserFlashcardDirect(
  uid: string,
  card: Flashcard
): Promise<void> {
  const safeId = card.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "users", uid, "flashcards", safeId);
  const existing = await getDoc(ref);

  const timesReviewed = Math.max(0, Math.min(100000, Math.round(card.timesReviewed || 0)));
  const timesCorrect = Math.max(0, Math.min(100000, Math.round(card.timesCorrect || 0)));

  if (!existing.exists()) {
    const createPayload: Record<string, unknown> = {
      id: safeId,
      uid,
      term: clampString(card.term, "Legal Concept", 240),
      definition: clampString(card.definition, "Legal principle", 4000),
      subject: clampString(card.subject, "General Law", 80),
      timesReviewed,
      timesCorrect,
      mastered: Boolean(card.mastered),
      createdAtLabel: clampString(card.createdAt, "Saved", 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (card.example && card.example.trim()) {
      createPayload.example = card.example.trim().slice(0, 1500);
    }
    if (card.articleId && card.articleId.trim()) {
      createPayload.articleId = card.articleId.trim().slice(0, 200);
    }
    if (card.articleTitle && card.articleTitle.trim()) {
      createPayload.articleTitle = card.articleTitle.trim().slice(0, 300);
    }
    await setDoc(ref, createPayload);
  } else {
    const updatePayload: Record<string, unknown> = {
      term: clampString(card.term, "Legal Concept", 240),
      definition: clampString(card.definition, "Legal principle", 4000),
      subject: clampString(card.subject, "General Law", 80),
      timesReviewed,
      timesCorrect,
      mastered: Boolean(card.mastered),
      updatedAt: serverTimestamp(),
    };
    if (card.example !== undefined) {
      updatePayload.example = card.example.trim().slice(0, 1500);
    }
    await updateDoc(ref, updatePayload);
  }
}

export async function saveUserFlashcard(
  uid: string,
  card: Flashcard
): Promise<void> {
  const safeId = card.id.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/flashcards/${safeId}`;
  const cleanCard: Flashcard = { ...card, id: safeId };
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "saveUserFlashcard",
      path,
      label: `Save flashcard: ${cleanCard.term.slice(0, 36)}`,
      dedupeKey: `flashcard:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, card: cleanCard },
    },
    () => saveUserFlashcardDirect(uid, cleanCard),
    undefined,
    (err) => handleFirestoreError(err, OperationType.WRITE, path)
  );
}

async function deleteUserFlashcardDirect(
  uid: string,
  cardId: string
): Promise<void> {
  const safeId = cardId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "users", uid, "flashcards", safeId));
}

export async function deleteUserFlashcard(
  uid: string,
  cardId: string
): Promise<void> {
  const safeId = cardId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `users/${uid}/flashcards/${safeId}`;
  return executeFirestoreWriteWithSync(
    {
      uid,
      operation: "deleteUserFlashcard",
      path,
      label: "Delete flashcard",
      dedupeKey: `flashcard:${uid}:${safeId}`,
      mergeStrategy: "replace",
      payload: { uid, cardId: safeId },
    },
    () => deleteUserFlashcardDirect(uid, safeId),
    undefined,
    (err) => handleFirestoreError(err, OperationType.DELETE, path)
  );
}

export async function blockUser(uid: string, targetUid: string): Promise<string[]> {
  const safeTarget = targetUid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  if (!safeTarget || safeTarget === uid) return [];
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    const currentBlocked = Array.isArray(snap.data()?.blockedUids)
      ? (snap.data()?.blockedUids as string[])
      : [];
    if (currentBlocked.includes(safeTarget)) return currentBlocked;
    const next = [...currentBlocked, safeTarget].slice(0, 200);
    await updateDoc(ref, {
      blockedUids: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function unblockUser(uid: string, targetUid: string): Promise<string[]> {
  const safeTarget = targetUid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const ref = doc(db, "users", uid);
  try {
    const snap = await getDoc(ref);
    const currentBlocked = Array.isArray(snap.data()?.blockedUids)
      ? (snap.data()?.blockedUids as string[])
      : [];
    if (!currentBlocked.includes(safeTarget)) return currentBlocked;
    const next = currentBlocked.filter((id) => id !== safeTarget);
    await updateDoc(ref, {
      blockedUids: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ---------- User Safety Reports & 8-Hour Automated Suspension (>5 Weekly Reports) ----------

const REPORT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SUSPENSION_DURATION_MS = 8 * 60 * 60 * 1000;
const WEEKLY_REPORT_SUSPEND_THRESHOLD = 5;

const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  harassment: "Harassment or abuse",
  spam: "Spam or unwanted messages",
  hate_speech: "Hate speech or discrimination",
  impersonation: "Impersonation or false identity",
  inappropriate_content: "Inappropriate content",
  scam_fraud: "Scam or fraudulent activity",
  other: "Community guidelines violation",
};

export async function reportUser(input: {
  reporter: StudentProfile;
  targetUid: string;
  targetName: string;
  reason: ReportReason;
  details?: string;
  contextRoomId?: string;
  contextMessageId?: string;
}): Promise<{ weeklyReportCount: number; triggeredSuspension: boolean; suspendedUntilMs: number }> {
  const safeReporterUid = input.reporter.uid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeTargetUid = input.targetUid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  if (!safeReporterUid || !safeTargetUid) {
    throw new Error("Invalid user specified for report.");
  }
  if (safeReporterUid === safeTargetUid) {
    throw new Error("You cannot report your own account.");
  }

  const reportId = `${safeTargetUid}__${safeReporterUid}`.slice(0, 128);
  const reportRef = doc(db, "userReports", reportId);
  const modRef = doc(db, "userModeration", safeTargetUid);
  const nowMs = Date.now();
  const weekCutoffMs = nowMs - REPORT_WINDOW_MS;
  const nowLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  try {
    return await runTransaction(db, async (tx) => {
      const reportSnap = await tx.get(reportRef);
      const modSnap = await tx.get(modRef);

      if (reportSnap.exists()) {
        const prevData = reportSnap.data() as Record<string, unknown>;
        const prevReportedAt =
          typeof prevData.reportedAtMs === "number" ? prevData.reportedAtMs : 0;
        if (nowMs - prevReportedAt < REPORT_WINDOW_MS) {
          throw new Error(
            "You have already reported this user within the past 7 days."
          );
        }
      }

      const prevMod = modSnap.exists()
        ? (modSnap.data() as Record<string, unknown>)
        : {};
      const prevTimestamps = Array.isArray(prevMod.weeklyReportTimestamps)
        ? (prevMod.weeklyReportTimestamps as unknown[]).filter(
            (t): t is number =>
              typeof t === "number" && Number.isFinite(t) && t >= weekCutoffMs
          )
        : [];
      const nextTimestamps = [...prevTimestamps, nowMs].slice(-50);
      const weeklyReportCount = nextTimestamps.length;

      const prevSuspendedUntilMs =
        typeof prevMod.suspendedUntilMs === "number" &&
        Number.isFinite(prevMod.suspendedUntilMs)
          ? prevMod.suspendedUntilMs
          : 0;
      const prevSuspensionCount =
        typeof prevMod.suspensionCount === "number" &&
        Number.isFinite(prevMod.suspensionCount)
          ? Math.max(0, Math.round(prevMod.suspensionCount))
          : 0;

      const exceedsThreshold = weeklyReportCount > WEEKLY_REPORT_SUSPEND_THRESHOLD;
      const isNewSuspensionTrigger = exceedsThreshold && prevSuspendedUntilMs <= nowMs;
      const suspendedUntilMs = exceedsThreshold
        ? Math.max(prevSuspendedUntilMs, nowMs + SUSPENSION_DURATION_MS)
        : prevSuspendedUntilMs;
      const suspensionCount = isNewSuspensionTrigger
        ? Math.min(1000, prevSuspensionCount + 1)
        : prevSuspensionCount;

      const reportPayload: Record<string, unknown> = {
        id: reportId,
        targetUid: safeTargetUid,
        targetName: clampString(input.targetName, "User", 80),
        reporterUid: safeReporterUid,
        reporterName: clampString(input.reporter.displayName, "Member", 80),
        reason: input.reason,
        details: clampString(input.details ?? "", "", 500),
        reportedAtMs: nowMs,
        createdAtLabel: nowLabel,
        createdAt: reportSnap.exists()
          ? reportSnap.data()?.createdAt ?? serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.contextRoomId) {
        reportPayload.contextRoomId = input.contextRoomId
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(0, 128);
      }
      if (input.contextMessageId) {
        reportPayload.contextMessageId = input.contextMessageId
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(0, 128);
      }

      const modPayload: Record<string, unknown> = {
        uid: safeTargetUid,
        weeklyReportTimestamps: nextTimestamps,
        weeklyReportCount,
        suspendedUntilMs,
        suspensionCount,
        lastReportReason: clampString(
          REPORT_REASON_LABELS[input.reason] ?? "Community guidelines violation",
          "Community guidelines violation",
          80
        ),
        lastReportedAtMs: nowMs,
        ...(typeof prevMod.appealNote === "string" && prevMod.appealNote
          ? { appealNote: prevMod.appealNote.slice(0, 600) }
          : {}),
        ...(typeof prevMod.appealSubmittedAtMs === "number" &&
        Number.isFinite(prevMod.appealSubmittedAtMs)
          ? { appealSubmittedAtMs: prevMod.appealSubmittedAtMs }
          : {}),
        updatedAt: serverTimestamp(),
      };

      tx.set(reportRef, reportPayload);
      tx.set(modRef, modPayload);

      return {
        weeklyReportCount,
        triggeredSuspension: exceedsThreshold,
        suspendedUntilMs,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("already reported this user")
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `userModeration/${safeTargetUid}`);
  }
}

export function subscribeUserModeration(
  uid: string,
  onData: (status: UserModerationStatus | null) => void,
  onError?: (err: Error) => void
): () => void {
  const safeUid = uid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  if (!safeUid || !auth.currentUser) {
    onData(null);
    return () => {};
  }
  const path = `userModeration/${safeUid}`;
  return onSnapshot(
    doc(db, "userModeration", safeUid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const d = snapshot.data() as Record<string, unknown>;
      const cutoff = Date.now() - REPORT_WINDOW_MS;
      const timestamps = Array.isArray(d.weeklyReportTimestamps)
        ? (d.weeklyReportTimestamps as unknown[]).filter(
            (t): t is number => typeof t === "number" && Number.isFinite(t) && t >= cutoff
          )
        : [];
      onData({
        uid: String(d.uid ?? safeUid),
        weeklyReportTimestamps: timestamps,
        weeklyReportCount:
          timestamps.length > 0
            ? timestamps.length
            : typeof d.weeklyReportCount === "number"
              ? d.weeklyReportCount
              : 0,
        suspendedUntilMs:
          typeof d.suspendedUntilMs === "number" ? d.suspendedUntilMs : 0,
        suspensionCount:
          typeof d.suspensionCount === "number" ? d.suspensionCount : 0,
        lastReportReason: String(d.lastReportReason ?? "Community safety review"),
        lastReportedAtMs:
          typeof d.lastReportedAtMs === "number" ? d.lastReportedAtMs : 0,
        ...(typeof d.appealNote === "string" && d.appealNote.trim()
          ? { appealNote: d.appealNote }
          : {}),
        ...(typeof d.appealSubmittedAtMs === "number"
          ? { appealSubmittedAtMs: d.appealSubmittedAtMs }
          : {}),
      });
    },
    (error) => {
      if (onError) onError(error);
      else console.warn(`Moderation listener notice (${path}):`, error.message);
    }
  );
}

export async function submitModerationAppeal(
  uid: string,
  appealNote: string
): Promise<void> {
  const safeUid = uid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const cleanNote = clampString(appealNote, "Requesting manual review of restriction.", 600);
  try {
    await updateDoc(doc(db, "userModeration", safeUid), {
      appealNote: cleanNote,
      appealSubmittedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userModeration/${safeUid}`);
  }
}

export async function liftUserSuspension(targetUid: string): Promise<void> {
  const safeUid = targetUid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  try {
    await updateDoc(doc(db, "userModeration", safeUid), {
      weeklyReportTimestamps: [],
      weeklyReportCount: 0,
      suspendedUntilMs: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userModeration/${safeUid}`);
  }
}

export function subscribeAllUserModerations(
  onData: (records: Record<string, UserModerationStatus>) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, "userModeration"), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, UserModerationStatus> = {};
      const cutoff = Date.now() - REPORT_WINDOW_MS;
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        const uid = String(d.uid ?? docSnap.id);
        const timestamps = Array.isArray(d.weeklyReportTimestamps)
          ? (d.weeklyReportTimestamps as unknown[]).filter(
              (t): t is number => typeof t === "number" && Number.isFinite(t) && t >= cutoff
            )
          : [];
        map[uid] = {
          uid,
          weeklyReportTimestamps: timestamps,
          weeklyReportCount: timestamps.length,
          suspendedUntilMs:
            typeof d.suspendedUntilMs === "number" ? d.suspendedUntilMs : 0,
          suspensionCount:
            typeof d.suspensionCount === "number" ? d.suspensionCount : 0,
          lastReportReason: String(d.lastReportReason ?? ""),
          lastReportedAtMs:
            typeof d.lastReportedAtMs === "number" ? d.lastReportedAtMs : 0,
          ...(typeof d.appealNote === "string" ? { appealNote: d.appealNote } : {}),
          ...(typeof d.appealSubmittedAtMs === "number"
            ? { appealSubmittedAtMs: d.appealSubmittedAtMs }
            : {}),
        };
      }
      onData(map);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}


// ---------- Live Editorial Essay Reactions (/essayReactions/{articleId}/votes/{uid}) ----------

function sanitizeReactionArticleId(articleId: string): string {
  return articleId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128) || "essay";
}

export function subscribeEssayReactions(
  articleId: string,
  currentUid: string | null | undefined,
  onData: (counts: EssayReactionCounts) => void
): () => void {
  const safeArticleId = sanitizeReactionArticleId(articleId);
  if (!auth.currentUser) {
    onData({ applaud: 0, insightful: 0, debate: 0, myReaction: null });
    return () => {};
  }
  const q = query(
    collection(db, "essayReactions", safeArticleId, "votes"),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      let applaud = 0;
      let insightful = 0;
      let debate = 0;
      let myReaction: EditorialReactionType | null = null;
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        const r = d.reaction;
        if (r === "applaud") applaud += 1;
        else if (r === "insightful") insightful += 1;
        else if (r === "debate") debate += 1;
        if (currentUid && (docSnap.id === currentUid || d.uid === currentUid)) {
          if (r === "applaud" || r === "insightful" || r === "debate") {
            myReaction = r;
          }
        }
      }
      onData({ applaud, insightful, debate, myReaction });
    },
    () => {
      // Fail quietly to zero counts if offline or unauthenticated
      onData({ applaud: 0, insightful: 0, debate: 0, myReaction: null });
    }
  );
}

export async function toggleEssayReaction(
  articleId: string,
  uid: string,
  reaction: EditorialReactionType,
  currentMyReaction: EditorialReactionType | null
): Promise<EditorialReactionType | null> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Sign in to react to essays.");
  }
  const safeArticleId = sanitizeReactionArticleId(articleId);
  const voteRef = doc(db, "essayReactions", safeArticleId, "votes", uid);
  if (currentMyReaction === reaction) {
    await deleteDoc(voteRef);
    return null;
  }
  await setDoc(voteRef, {
    uid,
    articleId: safeArticleId,
    reaction,
    updatedAt: serverTimestamp(),
  });
  return reaction;
}

export async function markMessageViewOnceOpened(input: {
  kind: "public" | "private" | "chamber";
  roomId: string;
  messageId: string;
  uid: string;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeMsgId = input.messageId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeUid = input.uid.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  if (!safeRoomId || !safeMsgId || !safeUid || !auth.currentUser) return;
  const colName =
    input.kind === "private"
      ? "privateDiscussions"
      : input.kind === "chamber"
        ? "chamberRooms"
        : "discussions";
  const msgRef = doc(db, colName, safeRoomId, "messages", safeMsgId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(msgRef);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const existing = Array.isArray(data.viewedOnceByUids)
      ? (data.viewedOnceByUids as unknown[]).filter(
          (u): u is string => typeof u === "string" && u.length > 0
        )
      : [];
    if (existing.includes(safeUid)) return;
    tx.update(msgRef, {
      viewedOnceByUids: [...existing, safeUid].slice(-300),
    });
  });
}

export function subscribeChamberUpdates(
  roomId: string,
  onData: (updates: ChamberUpdateItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeRoomId = roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const path = `chamberRooms/${safeRoomId}/updates`;
  const q = query(
    collection(db, "chamberRooms", safeRoomId, "updates"),
    orderBy("createdAt", "desc"),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const items: ChamberUpdateItem[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as Timestamp | undefined;
          const createdAtMs =
            ts && typeof ts.toMillis === "function" ? ts.toMillis() : now;
          const expiresAtMs =
            typeof data.expiresAtMs === "number" && Number.isFinite(data.expiresAtMs)
              ? data.expiresAtMs
              : createdAtMs + 86_400_000;
          return {
            id: String(data.id ?? d.id),
            roomId: String(data.roomId ?? safeRoomId),
            authorUid: String(data.authorUid ?? ""),
            authorName: String(data.authorName ?? "Member"),
            authorTrack: String(data.authorTrack ?? "Member"),
            text: String(data.text ?? ""),
            ...(typeof data.articleId === "string" && data.articleId
              ? { articleId: data.articleId }
              : {}),
            ...(typeof data.articleTitle === "string" && data.articleTitle
              ? { articleTitle: data.articleTitle }
              : {}),
            expiresAtMs,
            createdAtLabel: String(data.createdAtLabel ?? "Just now"),
            createdAtMs,
          };
        })
        .filter((u) => u.expiresAtMs > now && u.text.trim().length > 0);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createChamberUpdate(input: {
  roomId: string;
  author: StudentProfile;
  text: string;
  articleId?: string;
  articleTitle?: string;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const cleanText = input.text.trim().slice(0, 360);
  if (!cleanText || !auth.currentUser) {
    throw new Error("Enter a short chamber update.");
  }
  const updateId = `upd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const nowLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const payload: Record<string, unknown> = {
    id: updateId,
    roomId: safeRoomId,
    authorUid: input.author.uid,
    authorName: clampString(input.author.displayName, "Member", 80),
    authorTrack: clampString(input.author.lawLevel, "Member", 60),
    text: cleanText,
    expiresAtMs: Date.now() + 86_400_000,
    createdAtLabel: nowLabel,
    createdAt: serverTimestamp(),
  };
  if (input.articleId && input.articleId.trim()) {
    payload.articleId = input.articleId.trim().slice(0, 160);
  }
  if (input.articleTitle && input.articleTitle.trim()) {
    payload.articleTitle = input.articleTitle.trim().slice(0, 180);
  }
  await setDoc(doc(db, "chamberRooms", safeRoomId, "updates", updateId), payload);
}

export async function deleteChamberUpdate(input: {
  roomId: string;
  updateId: string;
}): Promise<void> {
  const safeRoomId = input.roomId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  const safeUpdateId = input.updateId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  await deleteDoc(doc(db, "chamberRooms", safeRoomId, "updates", safeUpdateId));
}

registerSyncRuntimeHandlers({
  executor: executeQueuedSyncEntry,
  getCurrentUid: () => auth.currentUser?.uid ?? null,
});

// -----------------------------------------------------------------------------
// Cross-Device Call Invites & Live WebRTC Signaling (Firestore-backed)
// -----------------------------------------------------------------------------

export interface FirestoreCallInvite {
  id: string;
  callId: string;
  roomId: string;
  roomKind: "public" | "private" | "chamber";
  roomTitle: string;
  mode: "audio" | "video";
  callerUid: string;
  callerName: string;
  callerAvatarUrl?: string;
  targetUids: string[];
  status: "ringing" | "answered" | "declined" | "cancelled" | "ended";
  respondedByUid?: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface FirestoreCallPeer {
  id: string;
  roomId: string;
  peerId: string;
  uid: string;
  displayName: string;
  track: string;
  country: string;
  avatarUrl?: string;
  mode: "audio" | "video";
  muted: boolean;
  videoOff: boolean;
  p2pPeers?: string[];
  joinedAtMs: number;
  lastSeenAtMs: number;
}

export interface FirestoreCallSignal {
  id: string;
  roomId: string;
  fromPeerId: string;
  fromUid: string;
  toPeerId: string;
  toUid: string;
  kind: "offer" | "answer" | "candidate" | "bye";
  payload: string;
  createdAtMs: number;
}

export function sanitizeCallId(value: string): string {
  const cleaned = (value || "").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 128);
  return cleaned || `call_${Date.now()}`;
}

export async function createCallInvite(input: {
  inviteId?: string;
  callId: string;
  roomId: string;
  roomKind: "public" | "private" | "chamber";
  roomTitle: string;
  mode: "audio" | "video";
  callerUid: string;
  callerName: string;
  callerAvatarUrl?: string;
  targetUids: string[];
}): Promise<string> {
  const safeTargets = Array.from(
    new Set(
      input.targetUids
        .map((u) => sanitizeCallId(u))
        .filter((u) => u && u !== input.callerUid)
    )
  );
  if (safeTargets.length === 0 || !auth.currentUser) {
    return "";
  }
  const safeInviteId = sanitizeCallId(
    input.inviteId || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const safeCallId = sanitizeCallId(input.callId);
  const safeRoomId = sanitizeCallId(input.roomId);
  const now = Date.now();
  const callerAv = sanitizeAvatarUrl(input.callerAvatarUrl);

  const chunks: string[][] = [];
  for (let i = 0; i < safeTargets.length; i += 100) {
    chunks.push(safeTargets.slice(i, i + 100));
  }

  // Best-effort cleanup of caller's expired invites so stale docs never clog query limits
  void getDocs(
    query(
      collection(db, "callInvites"),
      where("callerUid", "==", input.callerUid),
      limit(60)
    )
  )
    .then((oldSnap) =>
      Promise.all(
        oldSnap.docs.map(async (d) => {
          const data = d.data() as Record<string, unknown>;
          const exp = typeof data.expiresAtMs === "number" ? data.expiresAtMs : 0;
          if (exp > 0 && exp < now - 120_000) {
            await deleteDoc(d.ref).catch(() => {});
          }
        })
      )
    )
    .catch(() => {});

  try {
    await Promise.all(
      chunks.map((chunkTargets, idx) => {
        const chunkInviteId =
          idx === 0 ? safeInviteId : sanitizeCallId(`${safeInviteId}_c${idx}`);
        const payload: Record<string, unknown> = {
          id: chunkInviteId,
          callId: safeCallId,
          roomId: safeRoomId,
          roomKind: input.roomKind,
          roomTitle: clampString(input.roomTitle, "The Juris Review Call", 160),
          mode: input.mode === "video" ? "video" : "audio",
          callerUid: input.callerUid,
          callerName: clampString(input.callerName, "Member", 80),
          targetUids: chunkTargets,
          status: "ringing",
          createdAtMs: now,
          expiresAtMs: now + 60_000,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (callerAv) {
          payload.callerAvatarUrl = callerAv;
        }
        return setDoc(doc(db, "callInvites", chunkInviteId), payload);
      })
    );
    return safeInviteId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `callInvites/${safeInviteId}`);
    return "";
  }
}

export async function respondToCallInvite(input: {
  inviteId: string;
  uid: string;
  status: "answered" | "declined" | "cancelled" | "ended";
}): Promise<void> {
  const safeInviteId = sanitizeCallId(input.inviteId);
  const ref = doc(db, "callInvites", safeInviteId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const currentStatus = String(data.status ?? "");
    const callerUid = String(data.callerUid ?? "");
    if (callerUid === input.uid) {
      if (currentStatus === "ended" || currentStatus === "cancelled") return;
      await updateDoc(ref, {
        status: input.status === "ended" ? "ended" : "cancelled",
        respondedByUid: input.uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    if (currentStatus !== "ringing") return;
    await updateDoc(ref, {
      status: input.status === "declined" ? "declined" : "answered",
      respondedByUid: input.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if invite already transitioned or expired
  }
}

export async function cancelCallInvitesForRoom(
  roomId: string,
  callerUid: string
): Promise<void> {
  const safeRoomId = sanitizeCallId(roomId);
  try {
    const q = query(
      collection(db, "callInvites"),
      where("callerUid", "==", callerUid),
      limit(100)
    );
    const snap = await getDocs(q);
    const now = Date.now();
    await Promise.all(
      snap.docs.map(async (d) => {
        const data = d.data() as Record<string, unknown>;
        const exp = typeof data.expiresAtMs === "number" ? data.expiresAtMs : 0;
        if (exp > 0 && exp < now - 120_000) {
          await deleteDoc(d.ref).catch(() => {});
          return;
        }
        if (
          String(data.roomId ?? "") === safeRoomId &&
          String(data.status ?? "") === "ringing"
        ) {
          await updateDoc(d.ref, {
            status: "cancelled",
            respondedByUid: callerUid,
            expiresAtMs: now,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      })
    );
  } catch {
    // Best-effort cleanup
  }
}

export function subscribeCallInviteStatus(
  inviteId: string,
  onStatus: (
    status: "ringing" | "answered" | "declined" | "cancelled" | "ended",
    respondedByUid?: string
  ) => void
): () => void {
  const safeInviteId = sanitizeCallId(inviteId);
  return onSnapshot(
    doc(db, "callInvites", safeInviteId),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Record<string, unknown>;
      const raw = String(data.status ?? "ringing");
      const status: "ringing" | "answered" | "declined" | "cancelled" | "ended" =
        raw === "answered" ||
        raw === "declined" ||
        raw === "cancelled" ||
        raw === "ended"
          ? raw
          : "ringing";
      const respondedByUid =
        typeof data.respondedByUid === "string" && data.respondedByUid
          ? data.respondedByUid
          : undefined;
      onStatus(status, respondedByUid);
    },
    () => {
      // Non-fatal status listener error
    }
  );
}

export function subscribeIncomingCallInvites(
  uid: string,
  onData: (invites: FirestoreCallInvite[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, "callInvites"),
    where("targetUids", "array-contains", uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const invites: FirestoreCallInvite[] = snapshot.docs
        .map((d): FirestoreCallInvite => {
          const data = d.data() as Record<string, unknown>;
          const roomKind: FirestoreCallInvite["roomKind"] =
            data.roomKind === "private" || data.roomKind === "chamber"
              ? data.roomKind
              : "public";
          const mode: FirestoreCallInvite["mode"] =
            data.mode === "video" ? "video" : "audio";
          const status: FirestoreCallInvite["status"] =
            data.status === "answered" ||
            data.status === "declined" ||
            data.status === "cancelled" ||
            data.status === "ended"
              ? data.status
              : "ringing";
          return {
            id: String(data.id ?? d.id),
            callId: String(data.callId ?? d.id),
            roomId: String(data.roomId ?? ""),
            roomKind,
            roomTitle: String(data.roomTitle ?? "The Juris Review Call"),
            mode,
            callerUid: String(data.callerUid ?? ""),
            callerName: String(data.callerName ?? "Member"),
            ...(typeof data.callerAvatarUrl === "string" && data.callerAvatarUrl
              ? { callerAvatarUrl: data.callerAvatarUrl }
              : {}),
            targetUids: Array.isArray(data.targetUids)
              ? (data.targetUids as unknown[]).filter(
                  (u): u is string => typeof u === "string"
                )
              : [],
            status,
            ...(typeof data.respondedByUid === "string" && data.respondedByUid
              ? { respondedByUid: data.respondedByUid }
              : {}),
            createdAtMs:
              typeof data.createdAtMs === "number" ? data.createdAtMs : 0,
            expiresAtMs:
              typeof data.expiresAtMs === "number" ? data.expiresAtMs : 0,
          };
        })
        .filter(
          (inv) =>
            inv.status === "ringing" &&
            inv.callerUid !== uid &&
            inv.roomId.length > 0 &&
            inv.expiresAtMs > now - 45_000
        )
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(invites);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function ensureFirestoreCallRoom(
  roomId: string,
  uid: string
): Promise<string> {
  const safeRoomId = sanitizeCallId(roomId);
  const ref = doc(db, "callRooms", safeRoomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        id: safeRoomId,
        roomId: safeRoomId,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Check if created concurrently by another peer
      const recheck = await getDoc(ref).catch(() => null);
      if (!recheck || !recheck.exists()) {
        throw new Error("Could not initialize call room.");
      }
    }
  }
  return safeRoomId;
}

export async function joinFirestoreCallRoom(input: {
  roomId: string;
  peerId: string;
  uid: string;
  displayName: string;
  track: string;
  country: string;
  avatarUrl?: string;
  mode: "audio" | "video";
  muted: boolean;
  videoOff: boolean;
}): Promise<void> {
  const safeRoomId = await ensureFirestoreCallRoom(input.roomId, input.uid);
  const safePeerId = sanitizeCallId(input.peerId);
  const peersCol = collection(db, "callRooms", safeRoomId, "peers");

  const now = Date.now();
  const signalsCol = collection(db, "callRooms", safeRoomId, "signals");

  // Clean up any stale peer entries & leftover signal docs from prior sessions
  try {
    const [existingSnap, staleToSnap, staleFromSnap] = await Promise.all([
      getDocs(query(peersCol, where("uid", "==", input.uid), limit(20))),
      getDocs(query(signalsCol, where("toUid", "==", input.uid), limit(120))),
      getDocs(query(signalsCol, where("fromUid", "==", input.uid), limit(120))),
    ]);
    await Promise.all([
      ...existingSnap.docs.map(async (d) => {
        const data = d.data() as Record<string, unknown>;
        if (String(data.uid ?? "") === input.uid && d.id !== safePeerId) {
          await deleteDoc(d.ref).catch(() => {});
        }
      }),
      ...staleToSnap.docs.map(async (d) => {
        const data = d.data() as Record<string, unknown>;
        const createdMs = typeof data.createdAtMs === "number" ? data.createdAtMs : 0;
        const toPeer = String(data.toPeerId ?? "");
        if (toPeer !== safePeerId && (createdMs === 0 || createdMs < now - 15_000)) {
          await deleteDoc(d.ref).catch(() => {});
        }
      }),
      ...staleFromSnap.docs.map(async (d) => {
        const data = d.data() as Record<string, unknown>;
        const createdMs = typeof data.createdAtMs === "number" ? data.createdAtMs : 0;
        const fromPeer = String(data.fromPeerId ?? "");
        if (fromPeer !== safePeerId && (createdMs === 0 || createdMs < now - 15_000)) {
          await deleteDoc(d.ref).catch(() => {});
        }
      }),
    ]);
  } catch {
    // Non-fatal cleanup
  }
  const payload: Record<string, unknown> = {
    id: safePeerId,
    roomId: safeRoomId,
    peerId: safePeerId,
    uid: input.uid,
    displayName: clampString(input.displayName, "Member", 80),
    track: clampString(input.track, "LL.B.", 60),
    country: clampString(input.country || "Worldwide", "Worldwide", 60),
    mode: input.mode === "video" ? "video" : "audio",
    muted: Boolean(input.muted),
    videoOff: Boolean(input.videoOff),
    p2pPeers: [],
    joinedAtMs: now,
    lastSeenAtMs: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const safeAv = sanitizeAvatarUrl(input.avatarUrl);
  if (safeAv) {
    payload.avatarUrl = safeAv;
  }

  try {
    await setDoc(doc(db, "callRooms", safeRoomId, "peers", safePeerId), payload);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `callRooms/${safeRoomId}/peers/${safePeerId}`
    );
  }
}

export async function updateFirestoreCallPeer(input: {
  roomId: string;
  peerId: string;
  mode?: "audio" | "video";
  muted?: boolean;
  videoOff?: boolean;
  p2pPeers?: string[];
  displayName?: string;
  track?: string;
  country?: string;
  avatarUrl?: string;
}): Promise<void> {
  const safeRoomId = sanitizeCallId(input.roomId);
  const safePeerId = sanitizeCallId(input.peerId);
  const ref = doc(db, "callRooms", safeRoomId, "peers", safePeerId);
  const patch: Record<string, unknown> = {
    lastSeenAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (input.mode !== undefined) patch.mode = input.mode;
  if (input.muted !== undefined) patch.muted = Boolean(input.muted);
  if (input.videoOff !== undefined) patch.videoOff = Boolean(input.videoOff);
  if (input.p2pPeers !== undefined) patch.p2pPeers = input.p2pPeers.slice(0, 40);
  if (input.displayName !== undefined) {
    patch.displayName = clampString(input.displayName, "Member", 80);
  }
  if (input.track !== undefined) {
    patch.track = clampString(input.track, "LL.B.", 60);
  }
  if (input.country !== undefined) {
    patch.country = clampString(input.country || "Worldwide", "Worldwide", 60);
  }
  if (input.avatarUrl !== undefined) {
    const av = sanitizeAvatarUrl(input.avatarUrl);
    patch.avatarUrl = av || "";
  }
  try {
    await updateDoc(ref, patch);
  } catch {
    // Non-fatal if already left
  }
}

export async function leaveFirestoreCallRoom(
  roomId: string,
  peerId: string
): Promise<void> {
  const safeRoomId = sanitizeCallId(roomId);
  const safePeerId = sanitizeCallId(peerId);
  try {
    await deleteDoc(doc(db, "callRooms", safeRoomId, "peers", safePeerId));
  } catch {
    // Best-effort leave
  }
}

export function subscribeCallRoomPeers(
  roomId: string,
  onData: (peers: FirestoreCallPeer[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeRoomId = sanitizeCallId(roomId);
  const q = query(collection(db, "callRooms", safeRoomId, "peers"), limit(40));
  return onSnapshot(
    q,
    (snapshot) => {
      const cutoff = Date.now() - 180_000;
      const peers: FirestoreCallPeer[] = snapshot.docs
        .map((d): FirestoreCallPeer => {
          const data = d.data() as Record<string, unknown>;
          const mode: FirestoreCallPeer["mode"] =
            data.mode === "video" ? "video" : "audio";
          const updatedAtTs = data.updatedAt as
            | { toMillis?: () => number }
            | undefined;
          const serverUpdatedAtMs =
            updatedAtTs && typeof updatedAtTs.toMillis === "function"
              ? updatedAtTs.toMillis()
              : 0;
          const rawLastSeenAtMs =
            typeof data.lastSeenAtMs === "number" ? data.lastSeenAtMs : 0;
          const effectiveLastSeenAtMs = Math.max(
            rawLastSeenAtMs,
            serverUpdatedAtMs
          );
          return {
            id: String(data.id ?? d.id),
            roomId: String(data.roomId ?? safeRoomId),
            peerId: String(data.peerId ?? d.id),
            uid: String(data.uid ?? ""),
            displayName: String(data.displayName ?? "Member"),
            track: String(data.track ?? "LL.B."),
            country: String(data.country ?? "Worldwide"),
            ...(typeof data.avatarUrl === "string" && data.avatarUrl
              ? { avatarUrl: data.avatarUrl }
              : {}),
            mode,
            muted: Boolean(data.muted),
            videoOff: Boolean(data.videoOff),
            ...(Array.isArray(data.p2pPeers)
              ? {
                  p2pPeers: (data.p2pPeers as unknown[]).filter(
                    (u): u is string => typeof u === "string"
                  ),
                }
              : {}),
            joinedAtMs:
              typeof data.joinedAtMs === "number" ? data.joinedAtMs : 0,
            lastSeenAtMs: effectiveLastSeenAtMs,
          };
        })
        .filter((p) => p.uid.length > 0 && p.lastSeenAtMs >= cutoff)
        .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
      onData(peers);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function sendFirestoreCallSignal(input: {
  roomId: string;
  fromPeerId: string;
  fromUid: string;
  toPeerId: string;
  toUid: string;
  kind: "offer" | "answer" | "candidate" | "bye";
  payload: unknown;
}): Promise<void> {
  if (!auth.currentUser) return;
  const safeRoomId = sanitizeCallId(input.roomId);
  const safeFromPeerId = sanitizeCallId(input.fromPeerId);
  const safeToPeerId = sanitizeCallId(input.toPeerId);
  const signalId = sanitizeCallId(
    `sig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const serialized =
    typeof input.payload === "string"
      ? input.payload
      : JSON.stringify(input.payload);
  if (!serialized || serialized.length > 32_000) return;

  try {
    await setDoc(doc(db, "callRooms", safeRoomId, "signals", signalId), {
      id: signalId,
      roomId: safeRoomId,
      fromPeerId: safeFromPeerId,
      fromUid: input.fromUid,
      toPeerId: safeToPeerId,
      toUid: input.toUid,
      kind: input.kind,
      payload: serialized,
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal signaling drop
  }
}

export async function deleteFirestoreCallSignal(
  roomId: string,
  signalId: string
): Promise<void> {
  const safeRoomId = sanitizeCallId(roomId);
  const safeSignalId = sanitizeCallId(signalId);
  try {
    await deleteDoc(doc(db, "callRooms", safeRoomId, "signals", safeSignalId));
  } catch {
    // Non-fatal cleanup
  }
}

export function subscribeIncomingCallSignals(
  roomId: string,
  myUid: string,
  myPeerId: string,
  onSignals: (signals: FirestoreCallSignal[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeRoomId = sanitizeCallId(roomId);
  const safeMyPeerId = sanitizeCallId(myPeerId);
  const q = query(
    collection(db, "callRooms", safeRoomId, "signals"),
    where("toUid", "==", myUid),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const items: FirestoreCallSignal[] = [];
      for (const d of snapshot.docs) {
        const data = d.data() as Record<string, unknown>;
        const rawKind = String(data.kind ?? "candidate");
        const kind: FirestoreCallSignal["kind"] =
          rawKind === "offer" ||
          rawKind === "answer" ||
          rawKind === "bye"
            ? rawKind
            : "candidate";
        const createdAtMs =
          typeof data.createdAtMs === "number" ? data.createdAtMs : 0;
        const toPeerId = String(data.toPeerId ?? "");
        const fromPeerId = String(data.fromPeerId ?? "");
        const isStale = createdAtMs > 0 && now - createdAtMs > 45_000;
        if (toPeerId !== safeMyPeerId || isStale) {
          if (isStale || (toPeerId !== safeMyPeerId && (createdAtMs === 0 || now - createdAtMs > 15_000))) {
            void deleteDoc(d.ref).catch(() => {});
          }
          continue;
        }
        if (fromPeerId === safeMyPeerId) continue;
        items.push({
          id: String(data.id ?? d.id),
          roomId: String(data.roomId ?? safeRoomId),
          fromPeerId,
          fromUid: String(data.fromUid ?? ""),
          toPeerId,
          toUid: String(data.toUid ?? ""),
          kind,
          payload: String(data.payload ?? ""),
          createdAtMs,
        });
      }
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onSignals(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}




