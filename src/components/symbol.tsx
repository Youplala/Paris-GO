import {
  SymbolView as ExpoSymbolView,
  type AndroidSymbol,
  type SymbolViewProps as ExpoSymbolViewProps,
} from 'expo-symbols';
import { Platform } from 'react-native';

export type SFSymbolName = Extract<ExpoSymbolViewProps['name'], string>;

export type SymbolViewProps = Omit<ExpoSymbolViewProps, 'name'> & {
  name: SFSymbolName;
};

/**
 * Correspondance SF Symbols (iOS) → Material Symbols (Android, rendu par expo-symbols).
 * Toute nouvelle icône doit être ajoutée ici : sans entrée, rien ne s'affiche sur Android.
 */
const MATERIAL_SYMBOLS: Partial<Record<SFSymbolName, AndroidSymbol>> = {
  ellipsis: 'more_horiz',
  'list.bullet.rectangle': 'list_alt',
  'arrow.clockwise': 'refresh',
  'arrow.left.arrow.right': 'swap_horiz',
  'book.closed': 'menu_book',
  'camera.rotate': 'flip_camera_ios',
  'doc.text': 'description',
  'envelope.fill': 'mail',
  'hand.draw': 'gesture',
  'hand.draw.fill': 'gesture',
  'icloud.slash': 'cloud_off',
  'location.slash': 'location_disabled',
  'location.slash.fill': 'location_disabled',
  'person.crop.square': 'account_box',
  'person.crop.circle.badge.checkmark': 'account_circle',
  'person.crop.circle.badge.plus': 'person_add',
  plus: 'add',
  'arrow.counterclockwise': 'refresh',
  'arrow.left.and.right': 'swap_horiz',
  'arrow.right': 'arrow_forward',
  'arrow.up.left.and.arrow.down.right': 'open_in_full',
  'arrow.up.right': 'arrow_outward',
  'arrow.up.right.circle.fill': 'open_in_new',
  'book.closed.fill': 'menu_book',
  bookmark: 'bookmark',
  calendar: 'calendar_month',
  camera: 'photo_camera',
  'camera.fill': 'photo_camera',
  'chart.bar.fill': 'bar_chart',
  'chevron.left.forwardslash.chevron.right': 'code',
  envelope: 'mail',
  'hand.raised': 'back_hand',
  safari: 'public',
  'camera.viewfinder': 'center_focus_weak',
  checkmark: 'check',
  'checkmark.circle.fill': 'check_circle',
  'chevron.down': 'keyboard_arrow_down',
  'chevron.left': 'chevron_left',
  'chevron.right': 'chevron_right',
  'chevron.up': 'keyboard_arrow_up',
  circle: 'radio_button_unchecked',
  'circle.lefthalf.filled': 'contrast',
  'clock.fill': 'schedule',
  'exclamationmark.bubble': 'feedback',
  'exclamationmark.circle.fill': 'error',
  'exclamationmark.triangle.fill': 'warning',
  'hand.raised.fill': 'back_hand',
  'hand.tap.fill': 'touch_app',
  'info.circle': 'info',
  'info.circle.fill': 'info',
  iphone: 'smartphone',
  'iphone.gen3': 'smartphone',
  link: 'link',
  location: 'near_me',
  'location.fill': 'near_me',
  'location.north.line.fill': 'navigation',
  'lock.fill': 'lock',
  'lock.shield': 'shield_lock',
  'lock.shield.fill': 'shield_lock',
  magnifyingglass: 'search',
  map: 'map',
  'map.fill': 'map',
  mappin: 'location_on',
  'minus.magnifyingglass': 'zoom_out',
  'person.2.fill': 'group',
  photo: 'image',
  'photo.badge.exclamationmark': 'broken_image',
  'photo.on.rectangle': 'photo_library',
  eye: 'visibility',
  'eye.slash': 'visibility_off',
  'photo.on.rectangle.angled': 'photo_library',
  'photo.stack': 'photo_library',
  'photo.stack.fill': 'photo_library',
  'plus.magnifyingglass': 'zoom_in',
  'questionmark.circle.fill': 'help',
  'rectangle.split.2x1': 'splitscreen_left',
  scope: 'my_location',
  'square.and.arrow.up': 'share',
  'square.grid.3x3': 'grid_on',
  'square.on.square': 'filter_none',
  'text.badge.checkmark': 'fact_check',
  trash: 'delete',
  'trophy.fill': 'emoji_events',
  'wifi.exclamationmark': 'wifi_off',
  xmark: 'close',
  'xmark.circle.fill': 'cancel',
  'books.vertical': 'library_books',
  'checkmark.seal.fill': 'verified',
  film: 'movie',
  'mappin.and.ellipse': 'pin_drop',
  paperplane: 'send',
  'paperplane.fill': 'send',
  'person.crop.circle': 'account_circle',
  'rectangle.portrait': 'crop_portrait',
  'signpost.right': 'signpost',
  'square.and.arrow.down': 'download',
  'square.grid.2x2': 'grid_view',
  'text.quote': 'format_quote',
};

/**
 * `SymbolView` d'expo-symbols avec l'équivalent Material résolu automatiquement : l'appelant
 * continue de nommer l'icône en SF Symbol, comme sur iOS.
 */
export function SymbolView({ name, ...props }: SymbolViewProps) {
  const android = MATERIAL_SYMBOLS[name];
  if (__DEV__ && Platform.OS === 'android' && !android) {
    console.warn(`[symbol] Aucun Material Symbol pour « ${name} » : ajoutez-le dans MATERIAL_SYMBOLS.`);
  }
  return <ExpoSymbolView name={{ ios: name, android, web: android }} {...props} />;
}
