/** Matnni oddiy bo'lak va havolalarga ajratadi (chatda havola bosiladi). Oxiridagi tinish belgisi havolaga kirmaydi. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  return text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]}'»])/i)
    .filter(Boolean)
    .map((x) => (/^https?:\/\/./i.test(x) ? { text: x, href: x } : { text: x }));
}
