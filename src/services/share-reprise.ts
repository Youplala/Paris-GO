import { Platform, Share as NativeShare } from 'react-native';
import Share from 'react-native-share';

export type ShareRepriseInput = {
  title: string;
  /** Le texte et le lien, envoyés avec l'image. */
  message: string;
  /** L'image à joindre (fichier local). Sans elle, seul le texte part. */
  imageUri?: string;
  mimeType?: 'image/jpeg' | 'image/png';
};

const fileUrl = (uri: string) => (/^(file|content):\/\//.test(uri) ? uri : `file://${uri}`);

/**
 * Un seul geste : l'image, le texte et le lien partent ensemble dans la feuille de partage du
 * système. C'est l'app choisie qui décide ce qu'elle garde (Instagram ne garde que l'image).
 */
export async function shareReprise({ title, message, imageUri, mimeType = 'image/jpeg' }: ShareRepriseInput) {
  if (imageUri) {
    try {
      await Share.open({
        url: fileUrl(imageUri),
        type: mimeType,
        message,
        title,
        subject: title,
        failOnCancel: false,
      });
      return;
    } catch {
      // Image illisible ou module indisponible : on partage au moins le texte et le lien.
    }
  }
  await NativeShare.share(Platform.OS === 'ios' ? { message } : { title, message });
}
