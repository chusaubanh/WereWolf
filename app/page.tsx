import "./home.css";

import { HomeHero } from "@/components/home/HomeHero";
import { HomeSections } from "@/components/home/HomeSections";
import { SiteFooter } from "@/components/SiteNav";

export default function Home() {
  return (
    <div className="site-home">
      <HomeHero />
      <HomeSections />
      <SiteFooter />
    </div>
  );
}
