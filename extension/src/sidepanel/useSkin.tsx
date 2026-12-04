import { createContext, useContext, useEffect, useState } from 'react';
import type { Site } from '../shared/site';
import {
  isSkinOverride,
  panelVars,
  siteFromQuery,
  SKIN_OVERRIDE_KEY,
  SKINS,
  skinFor,
  type Skin,
  type SkinOverride,
} from '../shared/skins';

// The skin in use, so small components (the thinking log) can read its name and prompt.
export const SkinContext = createContext<Skin>(SKINS.dojo);
export const useSkin = () => useContext(SkinContext);

// The demo override (`dc:skinOverride`), followed live. Anything invalid reads as Auto.
export function useSkinOverride(): SkinOverride {
  const [override, setOverride] = useState<SkinOverride>(null);
  useEffect(() => {
    let live = true;
    void chrome.storage.local.get(SKIN_OVERRIDE_KEY).then((s) => live && setOverride(isSkinOverride(s[SKIN_OVERRIDE_KEY]) ? s[SKIN_OVERRIDE_KEY] : null));
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes[SKIN_OVERRIDE_KEY]) return;
      const v = changes[SKIN_OVERRIDE_KEY].newValue;
      setOverride(isSkinOverride(v) ? v : null);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      live = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);
  return override;
}

export function writeSkinOverride(next: SkinOverride): Promise<void> {
  return next ? chrome.storage.local.set({ [SKIN_OVERRIDE_KEY]: next }) : chrome.storage.local.remove(SKIN_OVERRIDE_KEY);
}

// Picks the skin: the snapshot's site, else the iframe URL's ?site=, else Dojo; then the demo override.
// Sets html[data-site] and the CSS variables so the whole panel reskins live.
export function useApplySkin(snapshotSite: Site | undefined): { skin: Skin; override: SkinOverride } {
  const override = useSkinOverride();
  const site = snapshotSite ?? siteFromQuery(location.search);
  const skin = skinFor(site, override);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.site = skin.site;
    for (const [name, value] of Object.entries(panelVars(skin))) root.style.setProperty(name, value);
  }, [skin]);
  return { skin, override };
}
