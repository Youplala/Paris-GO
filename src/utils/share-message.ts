import { SITE_URL } from '@/constants/legal';

export type ShareMessageInput = {
  /** Le nom du lieu, tel que l'app l'affiche (« Rue Pierre Lescot », « 5e arrondissement »). */
  place: string;
  beforeYear: number | string;
  /** Vrai quand c'est la photo de l'utilisateur, faux pour une reprise de l'Observatoire. */
  mine: boolean;
};

/** Le texte qui accompagne l'image partagée : une phrase, puis le lien du site. */
export function shareMessage({ place, beforeYear, mine }: ShareMessageInput): string {
  const lead = mine
    ? `${place}, en ${beforeYear} et aujourd’hui : j’ai refait la photo avec Paris GO.`
    : `${place}, en ${beforeYear} et aujourd’hui, à retrouver dans Paris GO.`;
  return `${lead}\nL’app pour refaire les photos du Paris d’hier : ${SITE_URL}`;
}

export const ARCHIVE_SOURCE_1970 = 'BHVP, fonds « C’était Paris en 1970 »';
export const ARCHIVE_SOURCE_OBSERVATOIRE = 'Observatoire photo participatif · CAUE de Paris';

/** Le crédit posé sur la photo d'archive : auteur, puis fonds. */
export function archiveCredit(year: number, author?: string): string {
  const source = year === 1970 ? ARCHIVE_SOURCE_1970 : ARCHIVE_SOURCE_OBSERVATOIRE;
  return `${author?.trim() || 'Auteur non renseigné'} · ${source}`;
}
