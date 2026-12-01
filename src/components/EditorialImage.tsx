import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";

interface EditorialImageProps {
  src?: string;
  alt: string;
  title: string;
  className?: string;
}

export function EditorialImage({ src, alt, title, className = "" }: EditorialImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-7 h-7 mb-2 opacity-60" strokeWidth={1.5} />
        <p className="font-display text-sm italic max-w-[24ch] leading-snug">{title}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
