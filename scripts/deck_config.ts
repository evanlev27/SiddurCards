export const REF_PREFIX = 'Siddur Ashkenaz, ';

export const HEBREW_VERSION = 'hebrew|The Metsudah siddur, 1981';
export const ENGLISH_VERSION = 'english|Translation based on the Metsudah linear siddur, by Avrohom Davis, 1981';

/** Sefaria node (title path under Siddur Ashkenaz); expands to every descendant leaf in index order. */
export interface NodeSpec {
  all: string;
  /** direct child titles to skip */
  except?: string[];
}

export interface DeckConfig {
  id: string;
  title: string;
  nodes: NodeSpec[];
}

export interface ServiceConfig {
  id: string;
  title: string;
  decks: DeckConfig[];
}

/** Display labels for Sefaria leaf titles. */
export const LABELS: Record<string, string> = {
  Keduasha: 'Kedushah',
  Alenu: 'Aleinu',
  "Mourner's Kaddish": 'Kaddish Yatom',
  'Half Kaddish': 'Chatzi Kaddish',
};

const SH = 'Weekday, Shacharit, ';
const MI = 'Weekday, Minchah, ';
const MA = 'Weekday, Maariv, ';
const all = (path: string, except?: string[]): NodeSpec => ({ all: path, except });

export const SERVICES: ServiceConfig[] = [
  {
    id: 'shacharit',
    title: 'Shacharit (Morning)',
    decks: [
      { id: 'shacharit-preparatory', title: 'Preparatory Prayers', nodes: [all(`${SH}Preparatory Prayers`)] },
      { id: 'shacharit-pesukei', title: "Pesukei D'Zimra", nodes: [all(`${SH}Pesukei Dezimra`)] },
      { id: 'shacharit-shema', title: 'Blessings of Shema & Shema', nodes: [all(`${SH}Blessings of the Shema`)] },
      { id: 'shacharit-amidah', title: 'Amidah (Shemoneh Esrei)', nodes: [all(`${SH}Amidah`)] },
      { id: 'shacharit-tachanun', title: 'Tachanun & Avinu Malkeinu', nodes: [all(`${SH}Post Amidah`)] },
      { id: 'shacharit-torah', title: 'Torah Reading', nodes: [all(`${SH}Torah Reading`)] },
      { id: 'shacharit-concluding', title: 'Concluding Prayers', nodes: [all(`${SH}Concluding Prayers`)] },
      { id: 'shacharit-post', title: 'After the Service', nodes: [all(`${SH}Post Service`)] },
    ],
  },
  {
    id: 'mincha',
    title: 'Mincha (Afternoon)',
    decks: [
      { id: 'mincha-ashrei', title: 'Ashrei', nodes: [all(`${MI}Ashrei`)] },
      { id: 'mincha-amidah', title: 'Amidah', nodes: [all(`${MI}Amida`)] },
      { id: 'mincha-tachanun', title: 'Tachanun & Avinu Malkeinu', nodes: [all(`${MI}Post Amidah`)] },
      { id: 'mincha-aleinu', title: 'Aleinu & Kaddish', nodes: [all(`${MI}Concluding Prayers`)] },
    ],
  },
  {
    id: 'maariv',
    title: "Ma'ariv (Evening)",
    decks: [
      {
        id: 'maariv-shema',
        title: 'Blessings of Shema & Shema',
        nodes: [all(`${MA}Vehu Rachum`), all(`${MA}Barchu`), all(`${MA}Blessings of the Shema`)],
      },
      { id: 'maariv-amidah', title: 'Amidah', nodes: [all(`${MA}Amidah`), all(`${MA}Kaddish Shalem`)] },
      { id: 'maariv-aleinu', title: 'Aleinu & Kaddish', nodes: [all(`${MA}Alenu`), all(`${MA}Mourner's Kaddish`)] },
      {
        id: 'maariv-seasonal',
        title: 'Seasonal Additions',
        nodes: [all(`${MA}Additions for Motza'ei Shabbat`), all(`${MA}Sefirat HaOmer`), all(`${MA}LeDavid`), all(`${MA}Birkat HaLevana`)],
      },
      { id: 'maariv-bedtime', title: 'Bedtime Shema', nodes: [all(`${MA}Keri'at Shema al Hamita`)] },
    ],
  },
  {
    id: 'berachot',
    title: 'Berachot / General',
    decks: [
      { id: 'berachot-birkat-hamazon', title: 'Birkat HaMazon', nodes: [all('Berachot, Birkat HaMazon')] },
      { id: 'berachot-common', title: 'Common Blessings', nodes: [all('Berachot', ['Birkat HaMazon'])] },
    ],
  },
];
