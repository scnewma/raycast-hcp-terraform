import { getPreferenceValues } from "@raycast/api";
import { getCachePath, getFrecencyPath } from "./paths";
import { parsePreferences, validatePreferences, type RawPreferences } from "./preferences";
import { refreshCache } from "./refresh";

export default async function Command() {
  const raw = getPreferenceValues<RawPreferences>();
  const prefs = parsePreferences(raw);
  const error = validatePreferences(prefs);

  if (error) {
    console.error(`Configuration error: ${error}`);
    return;
  }

  try {
    const count = await refreshCache(prefs, getCachePath(), getFrecencyPath());
    console.log(`Refreshed cache: ${count} workspaces`);
  } catch (error) {
    console.error(`Failed to refresh cache: ${error}`);
  }
}
