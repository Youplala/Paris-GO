# Réponse App Review — modèle pour le prochain candidat

À compléter après recette du **binaire exact**, puis à relire avant toute saisie dans App Store
Connect. Tous les `[CHAMPS]` sont en attente. Ne pas annoncer une vidéo jointe, un appareil testé,
une distribution ou une autorisation sans preuve. Voir [README.md](README.md) et
[SCRIPT-ENREGISTREMENT.md](SCRIPT-ENREGISTREMENT.md).

Le dernier état EAS fourni, 1.0.0 (17), commit 286795b du 27 novembre 2026, n’est pas la preuve du
candidat à soumettre ni de sa disponibilité dans le groupe `caue`. Les versions ci-dessous doivent
être celles du candidat effectivement retenu. Si #29 ajoute l’analyse d’audience avant l’App Store,
mettre à jour ce modèle et la politique publique.

---

Hello,

Please find below the information for Paris GO **[VERSION] ([BUILD])**, commit **[SHA]**.
Candidate availability in App Store Connect: **[VERIFIED STATUS AND DATE]**.

**1. Screen recording**

Recording: **[ACTUAL FILE / ATTACHMENT STATUS]**, made on **[PHYSICAL IPHONE MODEL]**, running
**[EXACT IOS VERSION]**, on **[DATE]**, using the candidate identified above. It shows **[ACTUAL
RECORDED FLOW AND PERMISSION PROMPTS]**. No real contribution was submitted during preparation.
Any fixture or dry-run footage must be identified as such and does not establish live submission.

**2. Devices and operating systems tested**

- Physical iPhone: **[MODEL, IOS, BUILD, DATE, OBSERVED RESULTS / REMAINING LIMITS]**.
- Other physical devices: **[ONLY IF ACTUALLY TESTED; OTHERWISE REMOVE THIS LINE]**.
- Simulator checks, separately: **[MODEL, OS, BUILD, DATE, RESULTS; OR PENDING]**.
- Build environment and native libraries: **[ACTUAL XCODE / BUILD PROFILE / EXPO / REACT NATIVE
  VERSIONS, CAMERA, PHOTOS/PICKER, SHARING, WEBVIEW AND MAP LIBRARIES IN THIS BINARY]**.

**3. Purpose and audience**

Paris GO is a free, ad-free, independent rephotography app for people interested in Paris,
photography and urban heritage. It helps users find viewpoints from the 1970 photo collection
held by the Bibliothèque historique de la Ville de Paris (BHVP), overlay a reference photograph
on the camera, keep their own photographs in “Mes photos”, compare and share before/after images,
and voluntarily contribute to the Observatoire photo participatif des paysages parisiens run by
the CAUE de Paris. The code is open source (MIT); photographs retain their own rights.

There is no account, purchase or subscription. Age rating: **[ACTUAL CONSOLE SETTING]**.
Analytics status for this binary: **[VERIFY; THE CURRENT SOURCE HAS NO ANALYTICS SDK]**.

**4. Setup and access**

No app login is required. Public data are bundled and refreshed from a public GitHub snapshot,
with local fallback. Remote photographs, map backgrounds and the official form require network
access; the app does not promise a fully offline map or image collection. Content concerns Paris,
but browsing can be tested elsewhere.

- Explore nearby viewpoints or browse without location; location is requested from the relevant
  user action. Open a viewpoint for the reference photograph, credits and available comparisons.
- Map: browse the 1970 grid and markers. Community: browse published photographs and credits.
  “Signaler cette photo” prepares a report e-mail or offers text to copy; the user sends it.
- Camera: open “Refaire cette photo”, grant camera access if requested, adjust the reference
  overlay and take a photograph. The review automatically stores it privately in “Mes photos”.
  After the animation, the app attempts an optional copy to Photos using add-only access and may
  request that permission. Refusing it does not remove the private copy. “Plus tard” leaves it
  available in Mes photos.
- Import: choose one existing photo through the private system Photos picker or Files picker.
  There is no general Photos-library read request. The app reads its available capture date and
  GPS, then stores a JPEG without EXIF, XMP, IPTC or comments, retaining colour profiles.
  An OS-masked location is not retrieved elsewhere. The date/GPS are kept separately in the
  local photo record to prepare the contribution point. Imported photos are not copied back into
  Photos. A missing GPS is not replaced with an invented precise capture location.
- Sharing: the system share sheet receives a before/after card with credits, a message and the
  public site link; the receiving app decides which items it retains. Sharing remains voluntary.
- Official form: “Contribuer à l’Observatoire” loads
  https://observatoire-photo.paris/elements/add in a WebView. It prepares date, place, coordinates,
  device information and two image files, reference first and current photo second.
  Opening the form makes the available photo coordinates
  available to the official form and its geocoder to prepare the address, before final submission.
  A notice beside the contribution action explains this beforehand. Identity is
  prefilled only if the user chose to remember contributor information locally; it can be
  forgotten. Consent boxes and the final send action remain manual. The comment is editable;
  an on-screen notice explains that “Photo refaite avec Paris GO.” is appended at user-triggered
  submission unless Paris GO is already mentioned. Please do not send a fictitious contribution
  to this live campaign. If the site fails to load, the app shows an error state.
- A receipt confirms reception, not publication. Moderation may take several days. Mes photos
  follows publication by matching the receipt identifier against the refreshed public snapshot,
  without matching identity or GPS. An uncertain deposit is marked for checking and is not
  automatically resent. Publication alerts are shown inside the app, without push notifications.

**5. External services and native libraries**

- MapKit via react-native-maps for the main iOS map; Google Maps SDK for the Android map.
  Android requires its restricted map key and separate device validation; Google’s SDK processes
  technical service data described in the privacy policy. OpenStreetMap supplies some map tiles.
- GitHub raw supplies the public snapshot. The app never queries the upstream Observatoire API
  at runtime; an offline ingestion script produces the filtered public snapshot.
- BHVP public viewer supplies archive images on demand, with credits and source permalinks.
- Automattic / i0.wp.com distributes Observatoire images.
- observatoire-photo.paris hosts the user-controlled official WebView form. Navigation and
  attachment authorization are restricted; the app does not submit on the user’s behalf.
- At voluntary form opening, its geocoder receives the available coordinates to prepare the
  address. The public form bundle uses Nominatim and may query geo.api.gouv.fr/communes for
  postal information. This was established by reading public code, without sending personal
  coordinates or claiming a physical-device network trace. Creating the contribution and
  uploading its photos through the form still require the user’s final validation.
- Native dependencies include Expo camera, location, image/document picker, image manipulation,
  file storage and add-only media library, react-native-share, react-native-view-shot and
  react-native-webview. Verify versions and permission declarations in the actual binary.
- The developer runs no user-account or photo-upload backend. No advertising or push service.
  Analytics for the submitted binary: **[CONFIRMED STATE, CONSISTENT WITH PRIVACY DECLARATIONS]**.

**6. Regional differences**

The interface is French and the geographic content is Paris. Distribution territories and any
differences for the submitted binary: **[VERIFY IN THE CONSOLE AND CANDIDATE]**.

**7. Third-party material**

- Public Observatoire stations, published retakes and contributor names are displayed with
  attribution and source links. No upstream contact data are included in the public snapshot.
- The 1970 grid is based on the CAUE public GeoJSON export. Archive photographs are loaded from
  BHVP source permalinks, with photographer and collection credits; the collection is not bundled.
- The app prepares a reference-image copy for the official form, and can export/share credited
  before/after cards and albums. These uses must be included in the rights evidence below.
- Some descriptive archive metadata come from paris-1970, which normalises BHVP catalogue records.
  OpenStreetMap attribution is retained.
- Written rights evidence: **[CAUE / BHVP / OTHER RELEVANT HOLDER, DATE, ACTUAL AUTHORIZED USES,
  DOCUMENT REFERENCE, OR EXPLICITLY PENDING]**. A draft request or partnership discussion does
  not establish authorization. Do not state that requests were sent or permissions received
  without supporting records.

Paris GO is independent and does not claim institutional endorsement.
Sources: https://youplala.github.io/Paris-GO/sources/
Support: https://youplala.github.io/Paris-GO/support/
Privacy: https://youplala.github.io/Paris-GO/confidentialite/
Source code: https://github.com/Youplala/reprise

Best regards,
Élie Brosset

---

## Notes courtes — compléter et vérifier avant saisie

Candidate **[VERSION / BUILD / SHA]**; tested on **[PHYSICAL DEVICE / IOS / DATE]**;
recording **[FILE / ATTACHMENT STATUS]**. No account, purchase or subscription.

Browse viewpoints, map and community; open “Refaire cette photo” for the camera overlay.
Review automatically keeps the photo in Mes photos, then attempts an optional add-only Photos
copy after the animation. Import uses the private Photos/Files picker, without general Photos
access or another library copy; capture date/GPS are stored separately from the re-encoded image.
The JPEG has no EXIF/XMP/IPTC/comments, retains colour profiles and does not restore OS-masked GPS.
Sharing is voluntary and includes credits and https://youplala.github.io/Paris-GO/.

“Contribuer à l’Observatoire” opens https://observatoire-photo.paris/elements/add. It prepares
public fields and two files; identity is prefilled only after local memorisation was chosen.
Before opening it, a notice explains that the form and its geocoder receive available photo
coordinates at opening to prepare the address. Nominatim and potentially geo.api.gouv.fr/communes
are used by the public form client, as observed in its source without sending personal GPS.
The user handles consent and send. A notice explains the comment signature “Photo refaite avec
Paris GO.” at submission. Do not submit a fictitious contribution. Reception does not establish
publication; moderation can take days, and uncertain deposits are not automatically resent.

External services: MapKit (iOS), Google Maps (Android), OpenStreetMap tiles, GitHub raw snapshot,
BHVP public viewer, i0.wp.com and official WebView form. No user-data backend operated by the
developer. Analytics status **[VERIFY AGAINST THIS BINARY AND #29]**.
Rights evidence **[ACTUAL DOCUMENTS / STATUS]**; credits and privacy at
https://youplala.github.io/Paris-GO/sources/ and https://youplala.github.io/Paris-GO/confidentialite/.
