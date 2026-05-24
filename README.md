# PixelPause

En lille React/Vite-webapp til klassiske browser-spil. Snake, Tetris, Pong og FreeCell er spilbare, og strukturen er gjort klar til flere spil.

## Start lokalt

Installer afhængigheder:

```sh
npm install
```

Start udviklingsserveren:

```sh
npm run dev
```

Vite viser den lokale adresse i terminalen.

## Struktur

```text
src/
  main.tsx
  registry.ts
  games/
    snake/
    tetris/
    pong/
    freecell/
  styles.css
```

Nye spil tilføjes i `src/games/` og registreres i `src/registry.ts`.
