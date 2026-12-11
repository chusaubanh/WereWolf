import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function MoreLink({ href, children }: { href: string; children: string }) {
  // /roles/[id] is intercepted into an overlay on a soft navigation from (info) and breaks one from "/", so load it fully.
  const Tag = href.startsWith("/roles/") ? "a" : Link;
  return <Tag className="landing-more" href={href}>{children} <ArrowRight size={17} aria-hidden="true" /></Tag>;
}
