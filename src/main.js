const app = document.querySelector("#app");

function getCurrentGame() {
  const params = new URLSearchParams(window.location.search);
  return games.find((game) => game.id === params.get("game"));
}

function renderShell() {
  const activeGame = getCurrentGame();

  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="index.html">
          <span class="brand-mark">S</span>
          <span>
            <strong>Spillesiden</strong>
            <small>Klassiske spil samlet ét sted</small>
          </span>
        </a>
        <nav class="nav-list" aria-label="Spil">
          ${games
            .map(
              (game) => `
                <a class="${activeGame?.id === game.id ? "active" : ""}" href="index.html?game=${game.id}">
                  ${game.shortTitle}
                </a>
              `,
            )
            .join("")}
        </nav>
      </header>

      <main class="main-view ${activeGame ? `game-page game-${activeGame.id}` : "home-page"}">
        ${activeGame ? gameView(activeGame) : homeView()}
      </main>
    </div>
  `;

  if (activeGame) {
    activeGame.mount(document.querySelector("#game-root"));
  }
}

function homeView() {
  return `
    <section class="intro">
      <div>
        <p class="eyebrow">Første version</p>
        <h1>Små klassikere, klar til korte pauser.</h1>
      </div>
      <p>
        Start med Snake, og brug strukturen herfra til at udvide med Tetris,
        Pong og flere spil efterhånden.
      </p>
    </section>

    <section class="game-grid" aria-label="Spiloversigt">
      ${games.map(gameCard).join("")}
    </section>
  `;
}

function gameCard(game) {
  return `
    <a class="game-card ${game.status === "coming-soon" ? "muted" : ""}" href="index.html?game=${game.id}">
      <span class="game-icon">${game.icon}</span>
      <span class="game-meta">
        <strong>${game.title}</strong>
        <small>${game.description}</small>
      </span>
      <span class="game-status">${game.statusLabel}</span>
    </a>
  `;
}

function gameView(game) {
  return `
    <section class="game-header">
      <a class="back-link" href="index.html">Tilbage</a>
      <div>
        <p class="eyebrow">${game.statusLabel}</p>
        <h1>${game.title}</h1>
        <p>${game.description}</p>
      </div>
    </section>
    <section id="game-root" class="game-root" aria-label="${game.title}"></section>
  `;
}

window.addEventListener("popstate", renderShell);
renderShell();
