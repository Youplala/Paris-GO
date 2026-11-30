/**
 * Le mode d'emploi du formulaire officiel, sur un seul écran : ce que Paris GO prépare, ce que
 * la personne fait elle-même, et ce qui se passe ensuite. Court, mais honnête sur le partage
 * des rôles : l'identité, le règlement et l'envoi restent entre ses mains.
 */
export const OFFICIAL_CONTRIBUTION_GUIDE = {
  title: 'Envoyer votre photo à l’Observatoire',
  steps: [
    {
      text: 'Paris GO prépare vos deux photos et la date. Vérifiez et précisez l’adresse dans le formulaire.',
      note: 'La photo de 1970 d’abord, votre photo actuelle ensuite. Le commentaire mentionnera « Photo refaite avec Paris GO ».',
    },
    {
      text: 'Vous indiquez votre nom et votre e‑mail, puis acceptez le règlement.',
    },
    {
      text: 'Appuyez une seule fois sur Envoyer et attendez la confirmation de l’Observatoire.',
      note: 'La modération peut prendre plusieurs jours. Mes photos suit ensuite la publication. Si la confirmation manque, vérifiez avant de renvoyer.',
    },
  ],
  action: 'C’est parti',
} as const;
