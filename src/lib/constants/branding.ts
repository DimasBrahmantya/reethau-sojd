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
  primaryColor: "#007941",
  primaryDarkColor: "#004F2A",
  primarySoftColor: "#E6F5EE",
  secondaryColor: "#00A262",
  accentColor: "#4BAB48",
  placeholderLogoPath: "/branding/reethau.png",
} as const;
