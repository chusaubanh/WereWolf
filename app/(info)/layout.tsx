import type { ReactNode } from "react";
import "../landing.css";
import "../home.css";
import "./info.css";
import { SiteFooter, SiteNav } from "@/components/SiteNav";

export default function InfoLayout({ children }: { children: ReactNode }) {
  return <div className="landing site-home"><SiteNav />{children}<SiteFooter /></div>;
}
