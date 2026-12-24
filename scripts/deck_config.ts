export const REF_PREFIX = 'Siddur Ashkenaz, ';

export const HEBREW_VERSION = 'hebrew|The Metsudah siddur, 1981';
export const ENGLISH_VERSION = 'english|Translation based on the Metsudah linear siddur, by Avrohom Davis, 1981';

export interface PrayerEntry {
  path: string;
  label: string;
  slug: string;
}

/** Expand to every child of `path` found in the Sefaria index. */
export interface ChildrenOf {
  childrenOf: string;
  labelOverrides?: Record<string, string>;
}

export type PrayerSpec = PrayerEntry | ChildrenOf;

export interface DeckConfig {
  id: string;
  title: string;
  prayers: PrayerSpec[];
}

export interface ServiceConfig {
  id: string;
  title: string;
  decks: DeckConfig[];
}

const p = (path: string, label: string, slug: string): PrayerEntry => ({ path, label, slug });

const WD = 'Weekday, ';
const PREP = `${WD}Shacharit, Preparatory Prayers, `;
const PESUKEI = `${WD}Shacharit, Pesukei Dezimra, `;
const SHEMA = `${WD}Shacharit, Blessings of the Shema, `;
const CONCL = `${WD}Shacharit, Concluding Prayers, `;
const MAARIV_SHEMA = `${WD}Maariv, Blessings of the Shema, `;

export const SERVICES: ServiceConfig[] = [
  {
    id: 'shacharit',
    title: 'Shacharit (Morning)',
    decks: [
      {
        id: 'shacharit-preparatory',
        title: 'Preparatory Prayers',
        prayers: [
          p(`${PREP}Modeh Ani`, 'Modeh Ani', 'modeh-ani'),
          p(`${PREP}Netilat Yadayim`, 'Netilat Yadayim', 'netilat-yadayim'),
          p(`${PREP}Asher Yatzar`, 'Asher Yatzar', 'asher-yatzar'),
          p(`${PREP}Elokai Neshama`, 'Elokai Neshama', 'elokai-neshama'),
          p(`${PREP}Torah Blessings`, 'Torah Blessings', 'torah-blessings'),
          p(`${PREP}Ma Tovu`, 'Ma Tovu', 'ma-tovu'),
          p(`${PREP}Adon Olam`, 'Adon Olam', 'adon-olam'),
          p(`${PREP}Yigdal`, 'Yigdal', 'yigdal'),
          p(`${PREP}Morning Blessings`, 'Morning Blessings (Birkot HaShachar)', 'morning-blessings'),
        ],
      },
      {
        id: 'shacharit-pesukei',
        title: "Pesukei D'Zimra",
        prayers: [
          p(`${PESUKEI}Introductory Psalm`, 'Introductory Psalm', 'introductory-psalm'),
          p(`${PESUKEI}Barukh She'amar`, 'Baruch SheAmar', 'baruch-sheamar'),
          p(`${PESUKEI}Hodu`, 'Hodu', 'hodu'),
          p(`${PESUKEI}Mizmor Letoda`, 'Psalm 100', 'psalm-100'),
          p(`${PESUKEI}Yehi Chevod`, "Y'hi Chavod (18 verses)", 'yhi-chavod'),
          p(`${PESUKEI}Ashrei`, 'Ashrei', 'ashrei'),
          p(`${PESUKEI}Psalm 146`, 'Psalm 146', 'psalm-146'),
          p(`${PESUKEI}Psalm 147`, 'Psalm 147', 'psalm-147'),
          p(`${PESUKEI}Psalm 148`, 'Psalm 148', 'psalm-148'),
          p(`${PESUKEI}Psalm 149`, 'Psalm 149', 'psalm-149'),
          p(`${PESUKEI}Psalm 150`, 'Psalm 150', 'psalm-150'),
          p(`${PESUKEI}Closing Verses`, 'Closing Verses', 'closing-verses'),
          p(`${PESUKEI}Vayevarech David`, 'Vayivarech David', 'vayivarech-david'),
          p(`${PESUKEI}Ata Hu`, 'Ata Hu', 'ata-hu'),
          p(`${PESUKEI}Az Yashir`, 'Az Yashir', 'az-yashir'),
          p(`${PESUKEI}Yishtabach`, 'Yishtabach', 'yishtabach'),
        ],
      },
      {
        id: 'shacharit-shema',
        title: 'Blessings of Shema & Shema',
        prayers: [
          p(`${SHEMA}Barchu`, 'Barchu', 'barchu'),
          p(`${SHEMA}First Blessing before Shema`, 'First Blessing before Shema', 'first-blessing-before-shema'),
          p(`${SHEMA}Second Blessing before Shema`, 'Second Blessing before Shema', 'second-blessing-before-shema'),
          p(`${SHEMA}Shema`, 'Shema', 'shema'),
          p(`${SHEMA}Blessing after Shema`, 'Blessing after Shema', 'blessing-after-shema'),
        ],
      },
      {
        id: 'shacharit-amidah',
        title: 'Amidah (Shemoneh Esrei)',
        prayers: [{ childrenOf: `${WD}Shacharit, Amidah`, labelOverrides: { Keduasha: 'Kedushah' } }],
      },
      {
        id: 'shacharit-concluding',
        title: 'Concluding Prayers',
        prayers: [
          p(`${CONCL}Ashrei`, 'Ashrei', 'ashrei'),
          p(`${CONCL}Lamenatze'ach`, "Lamenatze'ach", 'lamenatzeach'),
          p(`${CONCL}Uva Letzion`, 'Uva Letzion', 'uva-letzion'),
          p(`${CONCL}Alenu`, 'Aleinu', 'aleinu'),
        ],
      },
    ],
  },
  {
    id: 'mincha',
    title: 'Mincha (Afternoon)',
    decks: [
      { id: 'mincha-ashrei', title: 'Ashrei', prayers: [p(`${WD}Minchah, Ashrei`, 'Ashrei', 'ashrei')] },
      {
        id: 'mincha-amidah',
        title: 'Amidah',
        prayers: [{ childrenOf: `${WD}Minchah, Amida`, labelOverrides: { Keduasha: 'Kedushah' } }],
      },
      {
        id: 'mincha-aleinu',
        title: 'Aleinu',
        prayers: [p(`${WD}Minchah, Concluding Prayers, Alenu`, 'Aleinu', 'aleinu')],
      },
    ],
  },
  {
    id: 'maariv',
    title: "Ma'ariv (Evening)",
    decks: [
      {
        id: 'maariv-shema',
        title: 'Blessings of Shema & Shema',
        prayers: [
          p(`${WD}Maariv, Barchu`, 'Barchu', 'barchu'),
          p(`${MAARIV_SHEMA}First Blessing before Shema`, 'First Blessing before Shema', 'first-blessing-before-shema'),
          p(`${MAARIV_SHEMA}Second Blessing before Shema`, 'Second Blessing before Shema', 'second-blessing-before-shema'),
          p(`${MAARIV_SHEMA}Shema`, 'Shema', 'shema'),
          p(`${MAARIV_SHEMA}First Blessing after Shema`, 'First Blessing after Shema', 'first-blessing-after-shema'),
          p(`${MAARIV_SHEMA}Second Blessing after Shema`, 'Second Blessing after Shema', 'second-blessing-after-shema'),
          p(`${MAARIV_SHEMA}Third Blessing after Shema`, 'Third Blessing after Shema', 'third-blessing-after-shema'),
        ],
      },
      { id: 'maariv-amidah', title: 'Amidah', prayers: [{ childrenOf: `${WD}Maariv, Amidah` }] },
      { id: 'maariv-aleinu', title: 'Aleinu', prayers: [p(`${WD}Maariv, Alenu`, 'Aleinu', 'aleinu')] },
    ],
  },
  {
    id: 'berachot',
    title: 'Berachot / General',
    decks: [
      {
        id: 'berachot-birkat-hamazon',
        title: 'Birkat HaMazon',
        prayers: [p('Berachot, Birkat HaMazon', 'Birkat HaMazon', 'birkat-hamazon')],
      },
      {
        id: 'berachot-common',
        title: 'Common Blessings',
        prayers: [
          p('Berachot, Birkat Hanehenin, Eating, Barachot Rishonot', 'Blessings Before Eating', 'barachot-rishonot'),
          p('Berachot, Birkat Hanehenin, Eating, Brachot Achronot, Al Hamichyah', 'Al Hamichyah', 'al-hamichyah'),
          p('Berachot, Birkat Hanehenin, Eating, Brachot Achronot, Borei Nefashot', 'Borei Nefashot', 'borei-nefashot'),
          p(
            'Berachot, Birkat Hanehenin, Blessings on Sights Sounds and Smells',
            'Blessings on Sights, Sounds and Smells',
            'sights-sounds-smells',
          ),
          p('Berachot, Birkhot Hamitzvot', 'Blessings on Mitzvot', 'birkhot-hamitzvot'),
          p('Berachot, Tefillat HaDerech', "Traveler's Prayer", 'tefillat-haderech'),
        ],
      },
    ],
  },
];
