import { ExternalLink } from "lucide-react";
import { WhatsAppIcon } from "@/components/brand/social-icons";
import { whatsappBookingUrl } from "@/lib/booking";
import { cn } from "@/lib/utils";

const base =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text";

export function PlayoButton({ url, className }: { url: string | null; className?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(base, "border border-white/15 bg-white/5 text-white backdrop-blur hover:border-brand/50 hover:bg-white/10", className)}
    >
      Book on Playo <ExternalLink className="size-4" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/**
 * Opens WhatsApp with a ready-made booking message. Hidden until an admin sets
 * the booking number. WhatsApp green with ink text keeps AA contrast in both themes.
 */
export function WhatsAppBookButton({
  number,
  academyName,
  detail,
  label = "Book on WhatsApp",
  className,
}: {
  number: string | null;
  academyName: string;
  detail?: string;
  label?: string;
  className?: string;
}) {
  const href = whatsappBookingUrl(number, academyName, detail);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        base,
        "bg-[#25d366] text-ink shadow-[0_0_30px_-8px] shadow-[#25d366]/60 hover:bg-[#3ee07a] hover:shadow-[#25d366]/80",
        className,
      )}
    >
      <WhatsAppIcon className="size-5" />
      {label}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
