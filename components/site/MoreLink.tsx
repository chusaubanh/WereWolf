import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function MoreLink({ href, children }: { href: string; children: string }) {
  return <Link className="landing-more" href={href}>{children} <ArrowRight size={17} aria-hidden="true" /></Link>;
}
