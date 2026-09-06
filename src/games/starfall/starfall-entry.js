export function mountStarfall(root) {
  let disposed = false;
  let cleanup;
  root.innerHTML = '<div class="sf-loading" role="status">Starfall indlæses…</div>';
  import("./starfall.js").then(({ mount }) => {
    if (!disposed) cleanup = mount(root);
  }).catch(() => {
    if (!disposed) root.innerHTML = '<p role="alert">Starfall kunne ikke indlæses. Genindlæs siden og prøv igen.</p>';
  });
  return () => { disposed = true; cleanup?.(); };
}
