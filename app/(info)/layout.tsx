import type { ReactNode } from "react";
import "@fontsource-variable/cinzel";
import "../landing.css";
import "./info.css";
import { SiteFooter, SiteNav } from "@/components/SiteNav";

export default function InfoLayout({ children }: { children: ReactNode }) {
  return <div className="landing"><SiteNav />{children}<SiteFooter /></div>;
}
