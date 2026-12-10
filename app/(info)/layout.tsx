import type { ReactNode } from "react";
import "../home.css";
import "./info.css";
import { SiteFooter, SiteNav } from "@/components/SiteNav";

export default function InfoLayout({ children }: { children: ReactNode }) {
  return <div className="site-home"><SiteNav />{children}<SiteFooter /></div>;
}
