"use client";

import { useEffect, useState } from "react";
import { DownloadIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** Chromium naršyklių įvykis (nėra standartiniuose DOM tipuose). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  // iPadOS 13+ prisistato kaip „Macintosh“, bet turi jutiklinį ekraną
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

/**
 * „Įdiegti programėlę“ (9 etapas). Chromium naršyklėse – sisteminis diegimo langas (`beforeinstallprompt`),
 * iOS Safari – trumpa instrukcija. Įdiegtoje programėlėje nerodomas.
 */
export function InstallButton() {
  const t = useTranslations("pwa");
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    setIos(isIos());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (prompt) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          await prompt.prompt();
          await prompt.userChoice;
          setPrompt(null); // įvykis vienkartinis
        }}
      >
        <DownloadIcon />
        {t("install")}
      </Button>
    );
  }

  if (!ios) return null;
  return showIosHint ? (
    <div role="note" className="bg-muted flex items-start gap-2 rounded-md p-2 text-sm">
      <div>
        <p className="font-semibold">{t("iosTitle")}</p>
        <p>{t("iosHint")}</p>
      </div>
      <Button type="button" variant="ghost" size="icon" aria-label={t("dismiss")} onClick={() => setShowIosHint(false)}>
        <XIcon />
      </Button>
    </div>
  ) : (
    <Button type="button" variant="outline" size="sm" onClick={() => setShowIosHint(true)}>
      <DownloadIcon />
      {t("install")}
    </Button>
  );
}
