import { ImageSourcePropType } from 'react-native';

// The NoodleGames daily puzzles, for the Games page. From noodle_games'
// src/data/games.js (titles, descriptions, links, play time); the icons are
// each game's favicon, drawn to PNG. Add a game there, then here.

export interface Game {
  id: string;
  title: string;
  description: string;
  url: string;
  // Typical play time, in minutes.
  minutes: number;
  icon: ImageSourcePropType;
}

export const GAMES_HOME = 'https://noodlegames.co';

export const CROSSWORD: Game = {
  id: 'quill',
  title: 'Quill',
  description: "A daily mini crossword with a twist: a few starred answers share the day's theme.",
  url: 'https://quill.noodlegames.co',
  minutes: 2,
  icon: require('@/assets/images/games/quill.png'),
};

// The rest, in the order they came out: one is the Puzzle of the Day.
export const GAMES: Game[] = [
  {
    id: 'sequence',
    title: 'Sequence',
    description: 'Arrange six items in the correct order based on a daily prompt. Three attempts to get it right.',
    url: 'https://sequence.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/sequence.png'),
  },
  {
    id: 'chain-link',
    title: 'Chain Link',
    description: 'Draw a path through a 4×4 word grid where every step forms a compound word.',
    url: 'https://chainlink.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/chain-link.png'),
  },
  {
    id: 'hunch',
    title: 'Hunch',
    description: 'Five clues, one hidden answer. The earlier you guess right, the higher your score.',
    url: 'https://hunch.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/hunch.png'),
  },
  {
    id: 'knot',
    title: 'Knot',
    description: 'Find the word that follows three clues to form a compound word.',
    url: 'https://knot.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/knot.png'),
  },
  {
    id: 'pathways',
    title: 'Pathways',
    description: 'Connect matching colored pairs with a single line and fill every cell.',
    url: 'https://pathways.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/pathways.png'),
  },
  {
    id: 'realm',
    title: 'Realm',
    description: 'Place one crown in every row, column, and colored region. No two may touch.',
    url: 'https://realm.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/realm.png'),
  },
  {
    id: 'tandem',
    title: 'Tandem',
    description: 'Tap two words that pair up, in order, before the clock runs out. Every match buys more time.',
    url: 'https://tandem.noodlegames.co',
    minutes: 4,
    icon: require('@/assets/images/games/tandem.png'),
  },
  {
    id: 'tumble',
    title: 'Tumble',
    description: 'Drag letters around blocks and each other to line up the daily word in a single row.',
    url: 'https://tumble.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/tumble.png'),
  },
  {
    id: 'sway',
    title: 'Sway',
    description: 'Hang letter weights on a mobile until every bar balances. The hooks spell the hidden word.',
    url: 'https://sway.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/sway.png'),
  },
  {
    id: 'taper',
    title: 'Taper',
    description: 'Pluck one letter at a time, and every step must still be a word.',
    url: 'https://taper.noodlegames.co',
    minutes: 1,
    icon: require('@/assets/images/games/taper.png'),
  },
  {
    id: 'splice',
    title: 'Splice',
    description: 'Four hidden words are cut into pieces, with decoys mixed in. Splice them back together.',
    url: 'https://splice.noodlegames.co',
    minutes: 2,
    icon: require('@/assets/images/games/splice.png'),
  },
];
