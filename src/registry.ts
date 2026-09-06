import { mountBreakout } from "./games/breakout/breakout.js";
import { mountFreeCell } from "./games/freecell/freecell.js";
import { mountPong } from "./games/pong/pong.js";
import { mountSnake } from "./games/snake/snake.js";
import { mountTetris } from "./games/tetris/tetris.js";
import { mountStarfall } from "./games/starfall/starfall-entry.js";

export type GameCategory = "Arcade" | "Cards" | "Puzzle";

export type Game = {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  icon: string;
  category: GameCategory;
  statusLabel: string;
  featured?: boolean;
  mount: (root: HTMLElement) => void | (() => void);
};

export const games: Game[] = [
  {
    id: "starfall",
    title: "Starfall",
    shortTitle: "Starfall",
    description: "Fly through enemy fleets, upgrade your ship, and face three bosses.",
    icon: "✦",
    category: "Arcade",
    statusLabel: "Nyt spil",
    mount: mountStarfall,
  },
  {
    id: "snake",
    title: "Snake",
    shortTitle: "Snake",
    description: "Grow the line, dodge the walls, chase the next bite.",
    icon: "◆",
    category: "Arcade",
    statusLabel: "Spilbar",
    mount: mountSnake,
  },
  {
    id: "tetris",
    title: "Tetris",
    shortTitle: "Tetris",
    description: "Stack blocks, clear lines, and keep the board alive.",
    icon: "▦",
    category: "Puzzle",
    statusLabel: "Spilbar",
    featured: true,
    mount: mountTetris,
  },
  {
    id: "pong",
    title: "Pong",
    shortTitle: "Pong",
    description: "Two paddles, one ball, clean arcade timing.",
    icon: "●",
    category: "Arcade",
    statusLabel: "Spilbar",
    mount: mountPong,
  },
  {
    id: "breakout",
    title: "Breakout",
    shortTitle: "Breakout",
    description: "Smash brick grids, catch power-ups, and clear every level.",
    icon: "▰",
    category: "Arcade",
    statusLabel: "Spilbar",
    mount: mountBreakout,
  },
  {
    id: "freecell",
    title: "FreeCell",
    shortTitle: "FreeCell",
    description: "Sort the deck with open columns and four free cells.",
    icon: "♣",
    category: "Cards",
    statusLabel: "Spilbar",
    mount: mountFreeCell,
  },
];
