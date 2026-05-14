function mountComingSoon(root, title) {
  root.innerHTML = `
    <div class="empty-game">
      <span>Under opbygning</span>
      <h2>${title} kommer snart</h2>
      <p>Appen er gjort klar til flere spil. Snake er første færdige version.</p>
      <a class="primary-link" href="index.html?game=snake">Spil Snake</a>
    </div>
  `;
}
