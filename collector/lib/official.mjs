// واش الرابط ديال مؤسسة رسمية؟ (حكومة، الاتحاد الأوروبي، قنصلية...)
const OFFICIAL = [
  'europa.eu', 'boe.es', 'gob.es', 'gouv.fr', 'service-public.fr', 'gov.it', 'governo.it', 'gazzettaufficiale.it', 'inps.it',
  'belgium.be', 'fgov.be', 'vlaanderen.be', 'overheid.nl', 'rijksoverheid.nl', 'ind.nl', 'bund.de', 'bundesregierung.de', 'bamf.de',
  'canada.ca', 'gc.ca', 'gov', 'gov.ma', 'diplomatie.ma', 'consulat.ma', 'coe.int',
];

export function isOfficial(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return OFFICIAL.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}
