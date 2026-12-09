/** Friendly SW/EN text for the Ramani API's limit and quarantine answers. */

export type Lang = "sw" | "en";

const WAIT = /try again in (\d+) min/i;

export function friendlyError(status: number | undefined, detail: string, lang: Lang): string {
  if (status === 429) {
    if (/download limit/i.test(detail)) {
      return lang === "sw" ? "Umefikia kikomo cha kupakua faili hii." : "You have reached the download limit for this file.";
    }
    const minutes = Number(WAIT.exec(detail)?.[1] || 0);
    if (lang === "sw") {
      return minutes
        ? `Umejaribu mara nyingi kwa muda mfupi. Jaribu tena baada ya dakika ${minutes}.`
        : "Umejaribu mara nyingi kwa muda mfupi. Jaribu tena baadaye kidogo.";
    }
    return minutes
      ? `Too many tries in a short time. Please try again in ${minutes} min.`
      : "Too many tries in a short time. Please try again a little later.";
  }
  if (status === 409 && /being checked/i.test(detail)) {
    return lang === "sw" ? "Faili inakaguliwa. Itapatikana ikishakaguliwa." : "This file is being checked. It opens once the check is done.";
  }
  if (status === 410 && /safety scan/i.test(detail)) {
    return lang === "sw" ? "Faili hii imezuiwa na ukaguzi wa usalama." : "This file was blocked by the safety check.";
  }
  if (status === 400 && /safety scan/i.test(detail)) {
    return lang === "sw" ? "Faili hii haikupita ukaguzi wa usalama." : "This file did not pass the safety check.";
  }
  if (status === 403 && /can't message|cannot message|blocked/i.test(detail)) {
    return lang === "sw" ? "Huwezi kumtumia ujumbe mtu huyu." : "You can't message this person.";
  }
  return detail;
}

export function pageLang(): Lang {
  if (typeof document === "undefined") return "sw";
  return document.documentElement.lang === "en" ? "en" : "sw";
}
