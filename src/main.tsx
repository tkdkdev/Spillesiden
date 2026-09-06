import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { games, type Game, type GameCategory } from "./registry";
import "./styles.css";
import { previewSvg } from "./games/starfall/starfall-art.js";

type CategoryFilter = "All" | GameCategory;

const categories: CategoryFilter[] = ["All", "Arcade", "Cards", "Puzzle"];

function getGameFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return games.find((game) => game.id === params.get("game")) ?? null;
}

function navigateToGame(gameId?: string) {
  window.dispatchEvent(new CustomEvent("gamedeck:before-navigation"));
  const nextUrl = gameId ? `?game=${gameId}` : window.location.pathname;
  window.history.pushState({}, "", nextUrl);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function App() {
  const [activeGame, setActiveGame] = useState<Game | null>(() => getGameFromLocation());

  useEffect(() => {
    const syncRoute = () => setActiveGame(getGameFromLocation());
    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, []);

  return (
    <div className={`app-shell ${activeGame ? "playing" : ""} ${activeGame?.id === "starfall" ? "starfall-shell" : ""}`}>
      <Header activeGame={activeGame} />
      <main className={`main-view ${activeGame ? `game-page game-${activeGame.id}` : "home-page"}`}>
        {activeGame ? <GamePage game={activeGame} /> : <HomePage />}
      </main>
    </div>
  );
}

function Header({ activeGame }: { activeGame: Game | null }) {
  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => navigateToGame()}>
        <span className="brand-mark">GD</span>
        <span>
          <strong>GameDeck</strong>
          <small>Classic games, quick sessions</small>
        </span>
      </button>
      <nav className="nav-list" aria-label="Games">
        {games.map((game) => (
          <button
            className={activeGame?.id === game.id ? "active" : ""}
            key={game.id}
            type="button"
            onClick={() => navigateToGame(game.id)}
          >
            {game.shortTitle}
          </button>
        ))}
      </nav>
    </header>
  );
}

function HomePage() {
  const [filter, setFilter] = useState<CategoryFilter>("All");
  const [, refreshProgress] = useState(0);
  useEffect(() => {
    const refresh = () => refreshProgress((version) => version + 1);
    window.addEventListener("gamedeck:progress", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("gamedeck:progress", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const visibleGames = useMemo(
    () => games.filter((game) => filter === "All" || game.category === filter),
    [filter],
  );
  const featured = games.find((game) => game.featured) ?? games[0];

  return (
    <>
      <section className="shelf-hero">
        <div className="hero-copy">
          <p className="eyebrow">GameDeck Library</p>
          <h1>Pick a classic. Play a round. Keep the deck growing.</h1>
          <p className="hero-subtitle">Classic games, quick sessions</p>
          <div className="hero-stats" aria-label="Library status">
            <span>
              <strong>{games.length}</strong>
              <small>Playable</small>
            </span>
            <span>
              <strong>{categories.length}</strong>
              <small>Filters</small>
            </span>
            <span>
              <strong>+</strong>
              <small>More soon</small>
            </span>
          </div>
        </div>
        <div className="featured-game">
          <div className="featured-topline">
            <span className="featured-label">Continue playing</span>
            <span className="featured-category">{featured.category}</span>
          </div>
          <GamePreview game={featured} />
          <div>
            <strong>{featured.title}</strong>
            <p>{featured.description}</p>
          </div>
          <button type="button" onClick={() => navigateToGame(featured.id)}>
            Play now
          </button>
        </div>
      </section>

      <section className="library-toolbar" aria-label="Spilfiltre">
        <div>
          <h2>Game library</h2>
          <span>{games.length} games in the deck</span>
        </div>
        <div className="category-tabs">
          {categories.map((category) => (
            <button
              className={filter === category ? "active" : ""}
              key={category}
              type="button"
              onClick={() => setFilter(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      <section className="game-grid shelf-grid" aria-label="Spiloversigt">
        {visibleGames.map((game) => (
          <GameCard game={game} key={game.id} />
        ))}
        <article className="game-card future-card">
          <span className="game-icon future-icon">+</span>
          <span className="game-meta">
            <strong>Coming soon</strong>
            <small>New cards can join the library without changing the whole deck.</small>
          </span>
          <span className="game-status">Future slot</span>
        </article>
      </section>
    </>
  );
}

function GameCard({ game }: { game: Game }) {
  const progressLabel = getProgressLabel(game);

  return (
    <button className="game-card" type="button" onClick={() => navigateToGame(game.id)}>
      <GamePreview game={game} />
      <span className="game-meta">
        <span className="game-category">{game.category}</span>
        <strong>{game.title}</strong>
        <small>{game.description}</small>
      </span>
      <span className="game-status">{progressLabel}</span>
    </button>
  );
}

function getProgressLabel(game: Game) {
  if (game.id !== "breakout") return game.statusLabel;

  try {
    const progress = JSON.parse(localStorage.getItem("gamedeck.breakout.progress") ?? "{}");
    const parsedScore = Number(progress.bestScore);
    const parsedLevel = Number(progress.highestLevel);
    const bestScore = Number.isFinite(parsedScore) ? Math.max(0, Math.floor(parsedScore)) : 0;
    const highestLevel = Number.isFinite(parsedLevel)
      ? Math.min(8, Math.max(1, Math.floor(parsedLevel)))
      : 1;
    return `Highscore ${bestScore} · Level ${highestLevel}`;
  } catch {
    return game.statusLabel;
  }
}

function GamePreview({ game }: { game: Game }) {
  if (game.id === "starfall") {
    return <span className="game-preview preview-starfall" aria-hidden="true"><img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}`} alt="" /></span>;
  }
  return (
    <span className={`game-preview preview-${game.id}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

function GamePage({ game }: { game: Game }) {
  return (
    <>
      <section className="game-header">
        <button className="back-link" type="button" onClick={() => navigateToGame()}>
          Tilbage
        </button>
        <div>
          <p className="eyebrow">{game.statusLabel}</p>
          <h1>{game.title}</h1>
          <p>{game.description}</p>
        </div>
      </section>
      <GameHost game={game} />
    </>
  );
}

function GameHost({ game }: { game: Game }) {
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!rootRef.current) return undefined;
    rootRef.current.innerHTML = "";
    const cleanup = game.mount(rootRef.current);
    return () => {
      if (typeof cleanup === "function") cleanup();
      if (rootRef.current) rootRef.current.innerHTML = "";
    };
  }, [game]);

  return <section ref={rootRef} className="game-root" aria-label={game.title} />;
}

const gameDeckWindow = window as Window & { __gameDeckRoot?: ReturnType<typeof createRoot> };
const gameDeckRoot = gameDeckWindow.__gameDeckRoot ?? createRoot(document.querySelector("#app")!);
gameDeckWindow.__gameDeckRoot = gameDeckRoot;

gameDeckRoot.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
