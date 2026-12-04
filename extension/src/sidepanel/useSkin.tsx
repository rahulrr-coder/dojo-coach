import { createContext, useContext, useEffect } from 'react';
import type { Site } from '../shared/site';
import { panelVars, siteFromQuery, SKINS, skinFor, type Skin } from '../shared/skins';

// The skin in use, so small components (the thinking log) can read its name and prompt.
export const SkinContext = createContext<Skin>(SKINS.dojo);
export const useSkin = () => useContext(SkinContext);

// Picks the skin: the snapshot's site, else the iframe URL's ?site=, else Dojo.
// Sets html[data-site] and the CSS variables so the whole panel reskins live.
export function useApplySkin(snapshotSite: Site | undefined): Skin {
  const site = snapshotSite ?? siteFromQuery(location.search);
  const skin = skinFor(site);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.site = skin.site;
    for (const [name, value] of Object.entries(panelVars(skin))) root.style.setProperty(name, value);
  }, [skin]);
  return skin;
}
