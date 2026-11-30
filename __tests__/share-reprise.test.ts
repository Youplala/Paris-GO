import { Platform, Share as NativeShare } from 'react-native';
import Share from 'react-native-share';

import { SITE_URL } from '@/constants/legal';
import { shareReprise } from '@/services/share-reprise';
import { archiveCredit, shareMessage } from '@/utils/share-message';

describe('shareMessage', () => {
  it('nomme le lieu, l’année et finit par le lien du site', () => {
    const mine = shareMessage({ place: 'Rue Pierre Lescot', beforeYear: 1970, mine: true });
    expect(mine).toContain('Rue Pierre Lescot, en 1970 et aujourd’hui');
    expect(mine).toContain('j’ai refait la photo');
    expect(mine.endsWith('https://youplala.github.io/Paris-GO/')).toBe(true);

    const other = shareMessage({ place: 'Place des Vosges', beforeYear: 2008, mine: false });
    expect(other).not.toContain('j’ai refait');
    expect(other.endsWith('https://youplala.github.io/Paris-GO/')).toBe(true);
  });

  it('n’envoie jamais le dépôt GitHub', () => {
    expect(shareMessage({ place: 'X', beforeYear: 1970, mine: true })).not.toContain('github.com');
  });

  it('crédite l’auteur et le fonds', () => {
    expect(archiveCredit(1970, 'Georges E.')).toBe('Georges E. · BHVP, fonds « C’était Paris en 1970 »');
    expect(archiveCredit(2008)).toContain('Auteur non renseigné · Observatoire photo participatif');
  });
});

describe('shareReprise', () => {
  const open = Share.open as jest.Mock;
  beforeEach(() => {
    open.mockReset();
    open.mockResolvedValue({ success: true });
  });

  it('envoie l’image, le texte et le lien en un seul partage', async () => {
    const nativeShare = jest.spyOn(NativeShare, 'share');
    await shareReprise({ title: 'Lieu', message: `Texte\n${SITE_URL}`, imageUri: '/tmp/card.jpg' });
    expect(open).toHaveBeenCalledWith(expect.objectContaining({
      url: 'file:///tmp/card.jpg',
      type: 'image/jpeg',
      message: `Texte\n${SITE_URL}`,
      failOnCancel: false,
    }));
    expect(nativeShare).not.toHaveBeenCalled();
  });

  it('partage au moins le texte si l’image ne passe pas', async () => {
    open.mockRejectedValue(new Error('boom'));
    const nativeShare = jest.spyOn(NativeShare, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await shareReprise({ title: 'Lieu', message: 'Texte', imageUri: 'file:///tmp/card.jpg' });
    expect(nativeShare).toHaveBeenCalledWith(
      Platform.OS === 'ios'
        ? { message: 'Texte', url: 'file:///tmp/card.jpg' }
        : { title: 'Lieu', message: 'Texte' },
    );
  });
});
