// Everything that differs from one client to the next. The values come from src/brand.generated.json, which
// `npm run brand -- <client-id>` writes from brand/<client-id>/brand.json. See README.md ("Onboard a new client").
import brandJson from './brand.generated.json';

export interface Brand {
  id: string;
  appName: string;
  tagline?: string;
  apiUrl: string;
  webUrl: string;
  solutionsApiUrl?: string;
  support?: { phone?: string; email?: string };
  colors?: { light?: Record<string, string>; dark?: Record<string, string> };
}

export const BRAND = brandJson as Brand;

/** The client's website sign-in page (used by the "Open web" buttons). */
export const webLoginUrl = `${BRAND.webUrl}/login`;
