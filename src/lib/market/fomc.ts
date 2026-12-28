/** From federalreserve.gov/monetarypolicy/fomccalendars.htm (page last updated 2026-12-09).
 *  The Fed marks each date tentative until confirmed at the preceding meeting. sep = economic projections. */
export const FOMC_2027 = [
  { start: "2027-01-26", end: "2027-01-27", sep: false }, { start: "2027-03-16", end: "2027-03-17", sep: true },
  { start: "2027-04-27", end: "2027-04-28", sep: false }, { start: "2027-06-08", end: "2027-06-09", sep: true },
  { start: "2027-07-27", end: "2027-07-28", sep: false }, { start: "2027-09-14", end: "2027-09-15", sep: true },
  { start: "2027-10-26", end: "2027-10-27", sep: false }, { start: "2027-11-16", end: "2027-11-17", sep: true },
];
export const upcomingFomc = (today: string) => FOMC_2027.filter((m) => m.end >= today);
