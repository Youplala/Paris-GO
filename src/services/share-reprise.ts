import { Platform, Share as NativeShare } from 'react-native';

type NativeShareModule = { open: (options: Record<string, unknown>) => Promise<unknown> };

export type ShareRepriseInput = {
  title: string;
  /** Le texte et le lien, envoyés avec l'image. */
  message: string;
  /** L'image à joindre (fichier local). Sans elle, seul le texte part. */
  imageUri?: string;
  mimeType?: 'image/jpeg' | 'image/png';
};

const fileUrl = (uri: string) => (/^(file|content):\/\//.test(uri) ? uri : `file://${uri}`);

let shareModule: NativeShareModule | null | undefined;
/**
 * react-native-share est natif : absent d'Expo Go, son chargement lève une erreur. On le charge
 * à la demande et l'app continue sans lui.
 */
function loadShareModule(): NativeShareModule | null {
  if (shareModule !== undefined) return shareModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    shareModule = (require('react-native-share') as { default: NativeShareModule }).default;
  } catch {
    shareModule = null;
  }
  return shareModule;
}

/**
 * Un seul geste : l'image, le texte et le lien partent ensemble dans la feuille de partage du
 * système. C'est l'app choisie qui décide ce qu'elle garde (Instagram ne garde que l'image).
 */
export async function shareReprise({ title, message, imageUri, mimeType = 'image/jpeg' }: ShareRepriseInput) {
  const module = imageUri ? loadShareModule() : null;
  if (imageUri && module) {
    try {
      await module.open({
        url: fileUrl(imageUri),
        type: mimeType,
        message,
        title,
        subject: title,
        failOnCancel: false,
      });
      return;
    } catch {
      // Image illisible : on partage au moins le texte et le lien.
    }
  }
  // Sans le module (Expo Go), iOS sait encore joindre le fichier au texte ; Android, le texte seul.
  await NativeShare.share(
    Platform.OS === 'ios'
      ? { message, ...(imageUri ? { url: fileUrl(imageUri) } : {}) }
      : { title, message },
  );
}
