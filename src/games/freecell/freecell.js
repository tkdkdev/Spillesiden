const freecellSuits = ["♠", "♥", "♦", "♣"];
const freecellSuitNames = {
  "♠": "Spar",
  "♥": "Hjerter",
  "♦": "Ruder",
  "♣": "Klør",
};
const freecellRanks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function mountFreeCell(root) {
  root.innerHTML = `
    <div class="freecell-layout">
      <div class="freecell-toolbar">
        <div class="score-strip freecell-score">
          <span><small>Træk</small><strong id="freecell-moves">0</strong></span>
          <span><small>Kort hjemme</small><strong id="freecell-home">0</strong></span>
          <span><small>Status</small><strong id="freecell-status">Klar</strong></span>
        </div>
        <div class="controls-row">
          <button id="freecell-new" type="button">Nyt spil</button>
          <button id="freecell-undo" type="button">Fortryd</button>
          <button id="freecell-auto" type="button">Auto</button>
        </div>
      </div>

      <div class="freecell-board" aria-label="FreeCell spilleplade">
        <section class="freecell-top">
          <div>
            <small>Free cells</small>
            <div id="freecell-cells" class="freecell-slots"></div>
          </div>
          <div>
            <small>Foundations</small>
            <div id="freecell-foundations" class="freecell-slots"></div>
          </div>
        </section>
        <section id="freecell-tableau" class="freecell-tableau"></section>
      </div>
    </div>
  `;

  const movesEl = root.querySelector("#freecell-moves");
  const homeEl = root.querySelector("#freecell-home");
  const statusEl = root.querySelector("#freecell-status");
  const cellsEl = root.querySelector("#freecell-cells");
  const foundationsEl = root.querySelector("#freecell-foundations");
  const tableauEl = root.querySelector("#freecell-tableau");
  const newButton = root.querySelector("#freecell-new");
  const undoButton = root.querySelector("#freecell-undo");
  const autoButton = root.querySelector("#freecell-auto");

  let state;
  let selected = null;
  let draggedSource = null;
  let pointerDrag = null;
  let suppressNextClick = false;
  let history = [];

  function newGame() {
    const deck = shuffle(createDeck());
    const tableau = Array.from({ length: 8 }, () => []);
    deck.forEach((card, index) => {
      tableau[index % 8].push(card);
    });

    state = {
      freecells: Array(4).fill(null),
      foundations: { "♠": 0, "♥": 0, "♦": 0, "♣": 0 },
      tableau,
      moves: 0,
      status: "Klar",
    };
    selected = null;
    history = [];
    render();
  }

  function createDeck() {
    return freecellSuits.flatMap((suit) =>
      freecellRanks.map((label, index) => ({
        id: `${suit}${label}`,
        suit,
        rank: index + 1,
        label,
        color: suit === "♥" || suit === "♦" ? "red" : "black",
      })),
    );
  }

  function shuffle(deck) {
    const cards = [...deck];
    for (let index = cards.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [cards[index], cards[swapIndex]] = [cards[swapIndex], cards[index]];
    }
    return cards;
  }

  function render() {
    movesEl.textContent = state.moves;
    homeEl.textContent = Object.values(state.foundations).reduce((total, rank) => total + rank, 0);
    statusEl.textContent = state.status;

    cellsEl.innerHTML = state.freecells.map((card, index) => slotTemplate("cell", index, card)).join("");
    foundationsEl.innerHTML = freecellSuits.map((suit) => foundationTemplate(suit)).join("");
    tableauEl.innerHTML = state.tableau.map(tableauColumnTemplate).join("");

    root.querySelectorAll("[data-slot]").forEach((slot) => {
      slot.addEventListener("click", () => handleSlotClick(slot.dataset));
      slot.addEventListener("dragover", handleDragOver);
      slot.addEventListener("dragleave", handleDragLeave);
      slot.addEventListener("drop", (event) => handleDrop(event, slot.dataset));
    });
    root.querySelectorAll("[data-card]").forEach((card) => {
      card.addEventListener("click", (event) => {
        event.stopPropagation();
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        handleCardClick(card.dataset);
      });
      card.addEventListener("dblclick", (event) => {
        event.stopPropagation();
        autoMoveSelectedCard(card.dataset);
      });
      card.addEventListener("dragstart", (event) => handleDragStart(event, card.dataset));
      card.addEventListener("dragend", handleDragEnd);
      card.addEventListener("dragover", handleDragOver);
      card.addEventListener("dragleave", handleDragLeave);
      card.addEventListener("drop", (event) => handleDrop(event, card.dataset));
      card.addEventListener("pointerdown", (event) => handlePointerDown(event, card.dataset));
    });
  }

  function slotTemplate(type, index, card) {
    return `
      <div class="freecell-slot ${selected?.type === type && selected.index === index ? "selected" : ""}" data-slot="${type}" data-index="${index}" role="button" tabindex="0" aria-label="${card ? cardName(card) : "Tom free cell"}">
        ${card ? cardTemplate(card, { type, index }) : ""}
      </div>
    `;
  }

  function foundationTemplate(suit) {
    const rank = state.foundations[suit];
    const card = rank ? { suit, rank, label: freecellRanks[rank - 1], color: suit === "♥" || suit === "♦" ? "red" : "black" } : null;
    return `
      <div class="freecell-slot foundation ${card?.color || ""}" data-slot="foundation" data-suit="${suit}" role="button" tabindex="0" aria-label="${freecellSuitNames[suit]} foundation">
        ${card ? cardTemplate(card, { type: "foundation", suit }) : `<span>${suit}</span>`}
      </div>
    `;
  }

  function tableauColumnTemplate(column, columnIndex) {
    return `
      <div class="freecell-column" data-slot="tableau" data-index="${columnIndex}" tabindex="0" aria-label="Kolonne ${columnIndex + 1}">
        ${column
          .map((card, cardIndex) =>
            cardTemplate(card, {
              type: "tableau",
              index: columnIndex,
              cardIndex,
              isMovable: canSelectSequence(columnIndex, cardIndex),
            }),
          )
          .join("")}
      </div>
    `;
  }

  function cardTemplate(card, meta) {
    const isSelected =
      selected?.type === meta.type &&
      selected.index === meta.index &&
      (selected.cardIndex === undefined || selected.cardIndex === meta.cardIndex);
    return `
      <button class="freecell-card ${card.color} ${isSelected ? "selected" : ""} ${meta.isMovable === false ? "locked" : ""}"
        data-card="${card.id}"
        data-type="${meta.type}"
        data-index="${meta.index ?? ""}"
        data-card-index="${meta.cardIndex ?? ""}"
        data-suit="${meta.suit ?? ""}"
        draggable="${cardCanDrag(meta) ? "true" : "false"}"
        type="button"
        aria-label="${cardName(card)}">
        <span>${card.label}</span>
        <span>${card.suit}</span>
      </button>
    `;
  }

  function cardCanDrag(meta) {
    return meta.type === "cell" || (meta.type === "tableau" && meta.isMovable !== false);
  }

  function handleCardClick(dataset) {
    const source = sourceFromDataset(dataset);
    if (!source) return;

    if (selected) {
      if (sameSelection(selected, source)) {
        selected = null;
        render();
        return;
      }
      if (tryMove(source)) return;
    }

    selected = source;
    state.status = "Valgt";
    render();
  }

  function handleSlotClick(dataset) {
    if (!selected) return;
    if (dataset.slot === "cell") {
      moveToFreecell(Number(dataset.index));
    }
    if (dataset.slot === "foundation") {
      moveToFoundation(dataset.suit);
    }
    if (dataset.slot === "tableau") {
      moveToTableau(Number(dataset.index));
    }
  }

  function sourceFromDataset(dataset) {
    if (dataset.type === "tableau") {
      const columnIndex = Number(dataset.index);
      const cardIndex = Number(dataset.cardIndex);
      if (!canSelectSequence(columnIndex, cardIndex)) return null;
      return { type: "tableau", index: columnIndex, cardIndex };
    }
    if (dataset.type === "cell") {
      return { type: "cell", index: Number(dataset.index) };
    }
    return null;
  }

  function handleDragStart(event, dataset) {
    const source = sourceFromDataset(dataset);
    if (!source) {
      event.preventDefault();
      return;
    }
    draggedSource = source;
    selected = source;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify(source));
    event.currentTarget.classList.add("dragging");
  }

  function handleDragOver(event) {
    if (!draggedSource) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    event.currentTarget.classList.add("drag-over");
  }

  function handleDragLeave(event) {
    event.currentTarget.classList.remove("drag-over");
  }

  function handleDrop(event, dataset) {
    if (!draggedSource) return;
    event.preventDefault();
    event.stopPropagation();
    root.querySelectorAll(".drag-over").forEach((element) => element.classList.remove("drag-over"));
    selected = draggedSource;
    const didMove = moveToDropTarget(dataset);
    draggedSource = null;
    if (!didMove) {
      selected = null;
    }
  }

  function handleDragEnd(event) {
    event.currentTarget.classList.remove("dragging");
    root.querySelectorAll(".drag-over").forEach((element) => element.classList.remove("drag-over"));
    draggedSource = null;
  }

  function moveToDropTarget(dataset) {
    if (dataset.slot === "cell" || dataset.type === "cell") {
      return moveToFreecell(Number(dataset.index));
    }
    if (dataset.slot === "foundation" || dataset.type === "foundation") {
      return moveToFoundation(dataset.suit);
    }
    if (dataset.slot === "tableau" || dataset.type === "tableau") {
      return moveToTableau(Number(dataset.index));
    }
    return false;
  }

  function handlePointerDown(event, dataset) {
    if (event.button !== 0 && event.pointerType !== "touch") return;
    const source = sourceFromDataset(dataset);
    if (!source) return;
    pointerDrag = {
      source,
      startX: event.clientX,
      startY: event.clientY,
      element: event.currentTarget,
      isDragging: false,
    };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function handlePointerMove(event) {
    if (!pointerDrag) return;
    const distance = Math.hypot(event.clientX - pointerDrag.startX, event.clientY - pointerDrag.startY);
    if (distance < 8 && !pointerDrag.isDragging) return;
    pointerDrag.isDragging = true;
    event.preventDefault();
    pointerDrag.element.classList.add("dragging");
    root.querySelectorAll(".drag-over").forEach((element) => element.classList.remove("drag-over"));
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-slot], [data-card]");
    if (target && root.contains(target)) {
      target.classList.add("drag-over");
    }
  }

  function handlePointerUp(event) {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    root.querySelectorAll(".drag-over").forEach((element) => element.classList.remove("drag-over"));
    if (!pointerDrag) return;
    pointerDrag.element.classList.remove("dragging");
    if (pointerDrag.isDragging) {
      suppressNextClick = true;
      selected = pointerDrag.source;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-slot], [data-card]");
      if (target && root.contains(target)) {
        moveToDropTarget(target.dataset);
      } else {
        selected = null;
        render();
      }
      window.setTimeout(() => {
        suppressNextClick = false;
      }, 0);
    }
    pointerDrag = null;
  }

  function tryMove(targetSource) {
    if (targetSource.type === "tableau") {
      return moveToTableau(targetSource.index);
    }
    if (targetSource.type === "cell") {
      return moveToFreecell(targetSource.index);
    }
    return false;
  }

  function moveToFreecell(index) {
    const moving = selectedCards();
    if (moving.length !== 1 || state.freecells[index]) return invalidMove();
    saveHistory();
    removeSelectedCards();
    state.freecells[index] = moving[0];
    completeMove();
    return true;
  }

  function moveToFoundation(suit) {
    const moving = selectedCards();
    const card = moving[0];
    if (moving.length !== 1 || !card || card.suit !== suit || card.rank !== state.foundations[suit] + 1) {
      return invalidMove();
    }
    saveHistory();
    removeSelectedCards();
    state.foundations[suit] += 1;
    completeMove();
    return true;
  }

  function moveToTableau(columnIndex) {
    const moving = selectedCards();
    const targetColumn = state.tableau[columnIndex];
    const firstCard = moving[0];
    if (!firstCard || selected?.type === "tableau" && selected.index === columnIndex) return invalidMove();
    if (targetColumn.length && !canStack(firstCard, targetColumn[targetColumn.length - 1])) return invalidMove();
    if (!targetColumn.length && moving.length > movableSequenceLimit(columnIndex)) return invalidMove();
    if (targetColumn.length && moving.length > movableSequenceLimit()) return invalidMove();

    saveHistory();
    removeSelectedCards();
    state.tableau[columnIndex].push(...moving);
    completeMove();
    return true;
  }

  function selectedCards() {
    if (!selected) return [];
    if (selected.type === "cell") {
      return state.freecells[selected.index] ? [state.freecells[selected.index]] : [];
    }
    if (selected.type === "tableau") {
      return state.tableau[selected.index].slice(selected.cardIndex);
    }
    return [];
  }

  function removeSelectedCards() {
    if (selected.type === "cell") {
      state.freecells[selected.index] = null;
    }
    if (selected.type === "tableau") {
      state.tableau[selected.index].splice(selected.cardIndex);
    }
  }

  function canSelectSequence(columnIndex, cardIndex) {
    const sequence = state.tableau[columnIndex].slice(cardIndex);
    if (!sequence.length) return false;
    return isValidSequence(sequence) && sequence.length <= movableSequenceLimit();
  }

  function isValidSequence(cards) {
    return cards.every((card, index) => index === 0 || canStack(card, cards[index - 1]));
  }

  function canStack(card, target) {
    return card.color !== target.color && card.rank + 1 === target.rank;
  }

  function movableSequenceLimit(targetColumnIndex) {
    const freecells = state.freecells.filter((card) => !card).length;
    const emptyColumns = state.tableau.filter((column, index) => !column.length && index !== targetColumnIndex).length;
    return (freecells + 1) * 2 ** emptyColumns;
  }

  function autoMoveSelectedCard(dataset) {
    const source = sourceFromDataset(dataset);
    if (!source) return;
    selected = source;
    const card = selectedCards()[0];
    if (selectedCards().length !== 1 || !card) return;
    moveToFoundation(card.suit);
  }

  function autoMoveSafeCards() {
    let moved = false;
    let changed = true;
    while (changed) {
      changed = false;
      const sources = [
        ...state.freecells.map((card, index) => ({ card, source: { type: "cell", index } })),
        ...state.tableau.map((column, index) => ({ card: column[column.length - 1], source: { type: "tableau", index, cardIndex: column.length - 1 } })),
      ];
      const match = sources.find(({ card }) => card && card.rank === state.foundations[card.suit] + 1);
      if (match) {
        selected = match.source;
        moveToFoundation(match.card.suit);
        moved = true;
        changed = true;
      }
    }
    if (!moved) {
      state.status = "Ingen sikre auto-træk";
      render();
    }
  }

  function saveHistory() {
    history.push(JSON.stringify(state));
    if (history.length > 80) history.shift();
  }

  function undo() {
    const previous = history.pop();
    if (!previous) {
      state.status = "Intet at fortryde";
      render();
      return;
    }
    state = JSON.parse(previous);
    selected = null;
    state.status = "Fortrudt";
    render();
  }

  function completeMove() {
    selected = null;
    state.moves += 1;
    state.status = isWon() ? "Vundet" : "Klar";
    render();
  }

  function invalidMove() {
    state.status = "Ulovligt træk";
    selected = null;
    render();
    return false;
  }

  function isWon() {
    return Object.values(state.foundations).every((rank) => rank === 13);
  }

  function sameSelection(a, b) {
    return a.type === b.type && a.index === b.index && a.cardIndex === b.cardIndex;
  }

  function cardName(card) {
    return `${card.label} ${freecellSuitNames[card.suit]}`;
  }

  newButton.addEventListener("click", newGame);
  undoButton.addEventListener("click", undo);
  autoButton.addEventListener("click", autoMoveSafeCards);

  newGame();
}
