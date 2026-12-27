import { Linking } from "react-native";
import { apiOrigin } from "./api";

/** Opens on the site what the app does not have yet. `path` starts with `/app/`. */
export const openWeb = (path: string) =>
  void Linking.openURL(`${apiOrigin}${path}`);
