import { getRequestConfig } from "next-intl/server";

// Kol kas viena kalba (KR1). Nauja kalba – naujas failas src/messages/<kalba>.json (KR2).
export const DEFAULT_LOCALE = process.env.APP_LOCALE ?? "lt";

export default getRequestConfig(async () => {
  const locale = DEFAULT_LOCALE;
  return {
    locale,
    timeZone: process.env.APP_TIMEZONE ?? "Europe/Vilnius",
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
