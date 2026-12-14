export const CHECK_DIMENSIONS = { pageWidth: 612, pageHeight: 792, width: 612, height: 252, micrBand: 45 } as const;

export const CHECK_TYPOGRAPHY = { regular: "Noto Serif Regular", bold: "Noto Serif Bold", micr: "MICR E-13B" } as const;

export type TemplateAuthorization = "pending" | "authorized";

export type TemplateConfiguration = {
  dimensions: typeof CHECK_DIMENSIONS;
  typography: typeof CHECK_TYPOGRAPHY;
  thumbnail: string | null;
  artwork: string | null;
  version: number;
  authorization: TemplateAuthorization;
  active: boolean;
};

export const DEFAULT_TEMPLATE_CONFIGURATION = {
  dimensions: CHECK_DIMENSIONS,
  typography: CHECK_TYPOGRAPHY,
  thumbnail: null,
  artwork: null,
  version: 1,
  authorization: "authorized",
  active: true,
} as const satisfies TemplateConfiguration;
