import { ReportFonts } from './buildTaskReport';

const BASE = '/fonts/ibm-plex-sans-arabic';

const toBase64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const fetchFont = async (file: string): Promise<string> => {
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) throw new Error(`Could not load the Arabic font (${res.status}).`);
  return toBase64(await res.arrayBuffer());
};

let cached: Promise<ReportFonts> | null = null;

// IBM Plex Sans Arabic (OFL), fetched once per page load and only for reports
// that contain Arabic text.
export const loadArabicReportFonts = (): Promise<ReportFonts> => {
  if (!cached) {
    cached = Promise.all([fetchFont('IBMPlexSansArabic-Regular.ttf'), fetchFont('IBMPlexSansArabic-Bold.ttf')])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch((err) => {
        cached = null; // let the next attempt retry
        throw err;
      });
  }
  return cached;
};
