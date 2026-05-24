import { mountFreeCell } from "./games/freecell/freecell.js";
import { mountPong } from "./games/pong/pong.js";
import { mountSnake } from "./games/snake/snake.js";
import { mountTetris } from "./games/tetris/tetris.js";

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
    id: "snake",
    title: "Snake",
    shortTitle: "Snake",
    description: "Spis æbler, voks dig længere, og undgå vægge og din egen hale.",
    icon: "◆",
    category: "Arcade",
    statusLabel: "Spilbar",
    mount: mountSnake,
  },
  {
    id: "tetris",
    title: "Tetris",
    shortTitle: "Tetris",
    description: "Klassiske brikker, linjer og stigende tempo.",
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
    description: "To bat, én bold og simple dueller mod computeren.",
    icon: "●",
    category: "Arcade",
    statusLabel: "Spilbar",
    mount: mountPong,
  },
  {
    id: "freecell",
    title: "FreeCell",
    shortTitle: "FreeCell",
    description: "Flyt alle kort hjem med fire frie felter og åbne kolonner.",
    icon: "♣",
    category: "Cards",
    statusLabel: "Spilbar",
    mount: mountFreeCell,
  },
];
