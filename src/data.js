// Shared constants used by the screens and the demo backend.

export const SURAHS = [
  [78, "al-Naba'"], [79, "al-Nazi'at"], [80, "'Abasa"], [81, "al-Takwir"], [82, "al-Infitar"],
  [83, "al-Mutaffifin"], [84, "al-Inshiqaq"], [85, "al-Buruj"], [86, "al-Tariq"], [87, "al-A'la"],
  [88, "al-Ghashiyah"], [89, "al-Fajr"], [90, "al-Balad"], [91, "al-Shams"], [92, "al-Layl"],
  [93, "al-Duha"], [94, "al-Sharh"], [95, "al-Tin"], [96, "al-'Alaq"], [97, "al-Qadr"],
  [98, "al-Bayyinah"], [99, "al-Zalzalah"], [100, "al-'Adiyat"], [101, "al-Qari'ah"], [102, "al-Takathur"],
  [103, "al-'Asr"], [104, "al-Humazah"], [105, "al-Fil"], [106, "Quraysh"], [107, "al-Ma'un"],
  [108, "al-Kawthar"], [109, "al-Kafirun"], [110, "al-Nasr"], [111, "al-Masad"], [112, "al-Ikhlas"],
  [113, "al-Falaq"], [114, "al-Nas"],
].map(([number, name]) => ({ number, name }));

export const surahName = (n) => SURAHS.find((s) => s.number === n)?.name ?? `Surah ${n}`;

// Fictional league teams.
export const OPPONENTS = [
  { name: "Riverside Ravens", color: "#2f3e5c" },
  { name: "Hilltop Hawks", color: "#7a2e2e" },
  { name: "Desert Foxes", color: "#c48a3a" },
  { name: "Harbor Sharks", color: "#3d6f7a" },
  { name: "Cedar Bears", color: "#4a5a2f" },
  { name: "Lakeside Otters", color: "#5b4a7a" },
  { name: "Canyon Rams", color: "#8a5a3a" },
];

export const JERSEYS = {
  brown: "#8e4520",
  olive: "#5d6b2f",
  navy: "#2b3a5e",
  sand: "#c9a66b",
};

export const KINDS = {
  sabaq: "Sabaq (new lines)",
  sabqi: "Sabaq para",
  manzil: "Manzil (revision)",
};

// "Today" matches the server: Eastern time.
export function appToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
  return parts; // YYYY-MM-DD
}

export function prettyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
