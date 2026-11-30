import { Redirect, useLocalSearchParams } from 'expo-router';

/** « Mes photos » est devenu un onglet : l'ancienne adresse y renvoie, filtre compris. */
export default function FieldbookAlias() {
  const params = useLocalSearchParams<{ view?: string; status?: string }>();
  return <Redirect href={{ pathname: '/photos', params }} />;
}
