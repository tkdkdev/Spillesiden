import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { games, type Game, type GameCategory } from "./registry";
import "./styles.css";

type CategoryFilter = "All" | GameCategory;

const categories: CategoryFilter[] = ["All", "Arcade", "Cards", "Puzzle"];

function getGameFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return games.find((game) => game.id === params.get("game")) ?? null;
}

function navigateToGame(gameId?: string) {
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
    <div className="app-shell">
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
        <span className="brand-mark">P</span>
        <span>
          <strong>PixelPause</strong>
          <small>Klassiske spil til korte pauser</small>
        </span>
      </button>
      <nav className="nav-list" aria-label="Spil">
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
  const visibleGames = useMemo(
    () => games.filter((game) => filter === "All" || game.category === filter),
    [filter],
  );
  const featured = games.find((game) => game.featured) ?? games[0];

  return (
    <>
      <section className="shelf-hero">
        <div>
          <p className="eyebrow">PixelPause Library</p>
          <h1>Et lille spilbibliotek, klar til næste pause.</h1>
        </div>
        <div className="featured-game">
          <span className="featured-label">Fortsæt med</span>
          <strong>{featured.title}</strong>
          <p>{featured.description}</p>
          <button type="button" onClick={() => navigateToGame(featured.id)}>
            Spil nu
          </button>
        </div>
      </section>

      <section className="library-toolbar" aria-label="Spilfiltre">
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
        <span>{games.length} spil og plads til flere</span>
      </section>

      <section className="game-grid shelf-grid" aria-label="Spiloversigt">
        {visibleGames.map((game) => (
          <GameCard game={game} key={game.id} />
        ))}
        <article className="game-card future-card">
          <span className="game-icon">+</span>
          <span className="game-meta">
            <strong>Næste spil</strong>
            <small>Biblioteket er bygget til flere klassikere, kategorier og spilformer.</small>
          </span>
          <span className="game-status">Kommer senere</span>
        </article>
      </section>
    </>
  );
}

function GameCard({ game }: { game: Game }) {
  return (
    <button className="game-card" type="button" onClick={() => navigateToGame(game.id)}>
      <span className="game-icon">{game.icon}</span>
      <span className="game-meta">
        <strong>{game.title}</strong>
        <small>{game.description}</small>
      </span>
      <span className="game-status">{game.statusLabel}</span>
    </button>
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

createRoot(document.querySelector("#app")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
