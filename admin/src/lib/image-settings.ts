import { readFile, writeFile } from "node:fs/promises";
import { DEFAULT_IMAGE_SETTINGS, resolveImageSettings, type ImageSettings } from "./image-options";
import { IMAGE_SETTINGS_FILE } from "./paths";

/** admin/image-settings.json. 없으면 기본값 */
export async function readImageSettings(): Promise<ImageSettings> {
  try {
    return resolveImageSettings(JSON.parse(await readFile(IMAGE_SETTINGS_FILE, "utf8")));
  } catch {
    return DEFAULT_IMAGE_SETTINGS;
  }
}

export async function writeImageSettings(settings: ImageSettings) {
  const resolved = resolveImageSettings(settings);
  await writeFile(IMAGE_SETTINGS_FILE, `${JSON.stringify(resolved, null, 2)}\n`);
  return resolved;
}
