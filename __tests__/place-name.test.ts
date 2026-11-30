import { arrondissementLabel, nearestArrondissement, sectorPlaceName, sectorStreet, streetKey } from '@/utils/place-name';

it('seuls les vingt arrondissements (et 75116) donnent un libellé, jamais « 0e arrondissement »', () => {
  expect(arrondissementLabel('75001')).toBe('1er arrondissement');
  expect(arrondissementLabel('75020')).toBe('20e arrondissement');
  expect(arrondissementLabel('75116')).toBe('16e arrondissement');
  for (const code of ['75000', '75021', '75070', '75912', '92120', undefined]) {
    expect(arrondissementLabel(code)).toBeUndefined();
  }
});

it('l’arrondissement le plus proche ignore les codes qui n’en sont pas', () => {
  const located = [
    { coordinate: { latitude: 48.8531, longitude: 2.3499 }, arrondissement: '75000' },
    { coordinate: { latitude: 48.854, longitude: 2.352 }, arrondissement: '75004' },
  ];
  expect(nearestArrondissement({ latitude: 48.853, longitude: 2.3499 }, located)).toBe('75004');
});

it('un secteur porte sa rue la plus citée si elle passe par là, sinon son arrondissement, sinon son numéro', () => {
  const metadata = [
    { locations: ['pont du Carrousel', 'rue Pierre Lescot'] },
    { locations: ['pont du Carrousel'] },
    { locations: ['rue Pierre Lescot'] },
    undefined,
    {},
  ];
  const center = { latitude: 48.861, longitude: 2.349 };
  // Une adresse publiée à 100 m confirme la rue Pierre Lescot ; le pont du Carrousel, cité plus
  // souvent mais à plus d'un kilomètre, est écarté.
  const located = [
    { coordinate: { latitude: 48.8619, longitude: 2.3492 }, arrondissement: '75001', address: '12 rue Pierre-Lescot, 75001 Paris' },
    { coordinate: { latitude: 48.8605, longitude: 2.3330 }, arrondissement: '75001', address: 'Pont du Carrousel, 75001 Paris' },
  ];
  expect(streetKey('12 rue Pierre-Lescot, 75001 Paris')).toBe('rue pierre-lescot');
  expect(sectorStreet([{ locations: ['rue Pierre-Lescot'] }, ...metadata], center, located)).toBe('Rue Pierre-Lescot');
  expect(sectorStreet(metadata, center, located)).toBeUndefined();
  const sector = { name: '785', coordinate: center };
  expect(sectorPlaceName({ ...sector, archiveMetadata: [{ locations: ['rue Pierre-Lescot'] }] }, located)).toBe('Rue Pierre-Lescot');
  expect(sectorPlaceName({ ...sector, archiveMetadata: metadata }, located)).toBe('1er arrondissement');
  expect(sectorPlaceName(sector, [])).toBe('Secteur 785');
});

it('le nom d’un point de l’Observatoire, qui est son adresse, suffit à confirmer la rue', () => {
  const located = [{ coordinate: { latitude: 48.8481, longitude: 2.3716 }, name: 'Avenue Ledru-Rollin, 75012 Paris' }];
  expect(sectorStreet([{ locations: ['avenue Ledru-Rollin'] }], { latitude: 48.848, longitude: 2.3715 }, located)).toBe('Avenue Ledru-Rollin');
});
