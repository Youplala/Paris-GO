type Coordinate = { latitude: number; longitude: number };

/** `[ouest, sud, est, nord]`, comme les carrés de 1970. */
export type CoordinateBounds = [number, number, number, number];

export function isInsideBounds(point: Coordinate, [west, south, east, north]: CoordinateBounds) {
  return point.longitude >= west && point.longitude <= east && point.latitude >= south && point.latitude <= north;
}

/**
 * Le point proposé au formulaire, du plus sûr au moins sûr : la position gardée avec la photo
 * (prise dans le viseur ou lue dans son GPS), le point exact de la reprise, puis la position
 * actuelle du téléphone si elle est dans le carré de la photo. Placer le repère à la main reste
 * le dernier recours.
 */
export function officialSubmissionCoordinate(input: {
  saved?: Coordinate;
  current?: Coordinate;
  station?: Coordinate;
  resumed: boolean;
  imported?: boolean;
  /** Le carré de 1970 de la photo, quand le lieu n'a pas de point exact. */
  area?: CoordinateBounds;
}) {
  if (input.saved) return input.saved;
  if (input.imported) return undefined;
  // Une photo reprise depuis Mes photos ne doit pas être déplacée n'importe où : seulement dans son carré.
  if (input.resumed) {
    return input.station ?? (input.current && input.area && isInsideBounds(input.current, input.area) ? input.current : undefined);
  }
  return input.current ?? input.station;
}

/** Synchronise le repère éditable du site avec le GPS de la photo, sans géocodage direct. */
export function buildOfficialLocationScript(coordinate: Partial<Coordinate>) {
  if (!Number.isFinite(coordinate.latitude) || !Number.isFinite(coordinate.longitude)
    || Math.abs(coordinate.latitude!) > 90 || Math.abs(coordinate.longitude!) > 180) return '';
  return `
    (() => {
      const latitude = ${coordinate.latitude};
      const longitude = ${coordinate.longitude};
      const signature = latitude + '|' + longitude;
      const stillPrepared = () => {
        const lat = Number(document.querySelector('#input-latitude')?.value);
        const lng = Number(document.querySelector('#input-longitude')?.value);
        return Math.abs(lat - latitude) < 0.000001 && Math.abs(lng - longitude) < 0.000001;
      };
      if (window.__parisGoLocationSignature === signature) return;
      window.clearTimeout(window.__parisGoLocationTimer);
      let attempts = 0;
      const sync = () => {
        const map = window.map;
        const control = document.querySelector('.leaflet-control-draggable-marker');
        if (!map || !control || !window.jQuery) {
          if (++attempts < 100) window.__parisGoLocationTimer = window.setTimeout(sync, 200);
          return;
        }
        // Une modification manuelle du repère gagne toujours sur le préremplissage.
        if (!stillPrepared()) return;
        window.__parisGoLocationSignature = signature;
        const jqWindow = window.jQuery(window);
        jqWindow.off('reverse-geocoded.parisGoLocation');
        jqWindow.one('reverse-geocoded.parisGoLocation', () => {
          if (stillPrepared()) document.querySelector('#choose-address-btn')?.click();
        });
        let marker;
        map.eachLayer((layer) => {
          if (layer.options?.draggable && typeof layer.getLatLng === 'function') marker = layer;
        });
        map.setView([latitude, longitude], 18);
        if (marker) {
          marker.setLatLng([latitude, longitude]);
          marker.fire('dragend');
        } else {
          // Le contrôle officiel crée son propre repère et effectue le géocodage inversé.
          control.click();
        }
      };
      sync();
    })(); true;
  `;
}
