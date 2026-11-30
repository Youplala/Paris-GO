type Coordinate = { latitude: number; longitude: number };

export function officialSubmissionCoordinate(input: {
  saved?: Coordinate;
  current?: Coordinate;
  station?: Coordinate;
  resumed: boolean;
}) {
  // Une photo reprise depuis le Carnet ne doit pas être déplacée à la position actuelle.
  return input.saved ?? (input.resumed ? input.station : input.current ?? input.station);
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
