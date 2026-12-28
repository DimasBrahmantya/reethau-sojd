/**
 * Branding constants locked to prototype-so-jd-reethau.figcraft ("Reethau Tokens").
 * Primary color is controlled via a single CSS variable (--brand-primary) and
 * company_settings.primary_color so it remains easy to update centrally.
 */
export const BRANDING_DEFAULTS = {
  companyName: "PT Reethau Cipta Energi",
  shortName: "Reethau",
  tagline: "CLEAN ENERGY",
  appSubtitle: "Manajemen SO & JD",
  address: "Jl. Darmawangsa Raya No. 8, Kebayoran Baru, Jakarta Selatan 12160",
  primaryColor: "#007643",
  primaryDarkColor: "#004D2B",
  primarySoftColor: "#E6F4EC",
  secondaryColor: "#46AC6A",
  accentColor: "#62B54E",
  placeholderLogoPath: "/branding/reethau-mark.svg",
} as const;
