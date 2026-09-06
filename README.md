# GameDeck

En lille React/Vite-webapp til klassiske browser-spil. Starfall, Snake, Tetris, Pong, Breakout og FreeCell er spilbare.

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
    breakout/
    starfall/
  styles.css
```

Nye spil tilføjes i `src/games/` og registreres i `src/registry.ts`.

## Starfall

Rumskydespil med ni bølger, tre bosser, dobbeltskud, laser, skjold, bomber og reparation.
Spillet bruger Phaser Arcade Physics og indlæses først, når man åbner det.

- Bevægelse: mus, træk på touchskærmen, piletaster eller A/D.
- Skibet skyder automatisk. Bombe: B/X eller bombeknappen.
- Pause: P. Ny mission: R. Lyd og musik har separate knapper.
- Skjold og liv vises øverst. Våbenbonussens resterende tid vises under spillefeltet.
- Bossens lysende kerne er sårbar. De senere bossers stråleangreb varsles med en rød korridor.
- Highscore, højeste bølge og lydindstillinger gemmes lokalt i browseren.

### Kontrol

`npm test` kører logiktestene. `npm run build` bygger produktionsversionen.

Den automatiske browsertest bruger en separat, skjult Chrome. Start først Vite på port 5174:

```sh
npm run dev -- --host 127.0.0.1 --port 5174
```

Kør derefter `npm run test:starfall` i en anden terminal. En anden serveradresse kan angives med `STARFALL_URL`.
Testen kontrollerer blandt andet kollisioner, alle bonusser, bossens kerne og stråleangreb,
hele kampagnen, pause, genstart, lagring og fire skærmstørrelser. Den bruger en isoleret browserprofil.
