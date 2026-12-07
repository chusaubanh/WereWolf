"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { translateEnglish } from "@/lib/translate";
import { safeGet, safeSet } from "@/lib/client";

type Language = "vi" | "en";
const Locale = createContext<{ language: Language; setLanguage: (language: Language) => void }>({
  language: "vi",
  setLanguage: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("vi");
  useEffect(() => {
    if (safeGet("masoi:language") === "en") setLanguage("en");
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === "en" ? "Werewolf — Host companion" : "Ma Sói — Quản trò";
  }, [language]);
  return <Locale.Provider value={{ language, setLanguage }}>{children}</Locale.Provider>;
}

export function useTranslate() {
  const { language } = useContext(Locale);
  return useCallback((value: string) => language === "en" ? translateEnglish(value) : value, [language]);
}

export function LanguageSwitch() {
  const { language, setLanguage } = useContext(Locale);
  return (
    <div className="language-switch" role="group" aria-label={language === "en" ? "Language" : "Ngôn ngữ"}>
      {(["vi", "en"] as const).map((option) => (
        <button type="button" key={option} lang={option} aria-pressed={language === option}
          aria-label={option === "vi" ? "Tiếng Việt" : "English"}
          onClick={() => { safeSet("masoi:language", option); setLanguage(option); }}>
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function SkipToMain() {
  const t = useTranslate();
  return <a className="skip-link" href="#main">{t("Vào nội dung chính")}</a>;
}
