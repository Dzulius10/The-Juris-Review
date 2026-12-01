import { useEffect, useState } from "react";

type AvatarSize = "xs" | "sm" | "md" | "lg";

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: AvatarSize;
  sizeClass?: string;
  textSizeClass?: string;
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP: Record<AvatarSize, { sizeClass: string; textSizeClass: string }> = {
  xs: { sizeClass: "w-5 h-5", textSizeClass: "text-[9px]" },
  sm: { sizeClass: "w-7 h-7", textSizeClass: "text-[10px]" },
  md: { sizeClass: "w-9 h-9", textSizeClass: "text-xs" },
  lg: { sizeClass: "w-11 h-11", textSizeClass: "text-sm" },
};

export function getMemberInitials(name: string): string {
  const parts = (name || "JR").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberAvatar({
  name,
  avatarUrl,
  size = "md",
  sizeClass,
  textSizeClass,
  inverted = false,
  className = "",
}: MemberAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const resolvedSizeClass = sizeClass ?? SIZE_MAP[size].sizeClass;
  const resolvedTextSizeClass = textSizeClass ?? SIZE_MAP[size].textSizeClass;

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${resolvedSizeClass} rounded-full object-cover shrink-0 border border-neutral-700 bg-neutral-900 ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`${resolvedSizeClass} rounded-full font-mono ${resolvedTextSizeClass} font-semibold inline-flex items-center justify-center shrink-0 border ${
        inverted
          ? "bg-white text-black border-white"
          : "bg-neutral-900 text-white border-neutral-700"
      } ${className}`}
    >
      {getMemberInitials(name)}
    </span>
  );
}
