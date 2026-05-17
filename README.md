# Spillesiden

En lille web-app til klassiske browser-spil. Snake, Tetris, Pong og FreeCell er spilbare, og strukturen er gjort klar til flere spil.

## Start lokalt

Du kan åbne `index.html` direkte i browseren.

Hvis du hellere vil køre den via en lokal server, kan du bruge:

Kør en simpel lokal server fra projektmappen:

```sh
python3 -m http.server 4173
```

Åbn derefter:

```text
http://localhost:4173
```

## Struktur

```text
src/
  games/
    snake/
    tetris/
    pong/
    freecell/
  lib/
  main.js
  registry.js
  styles.css
```

Nye spil tilføjes i `src/games/` og registreres i `src/registry.js`.
