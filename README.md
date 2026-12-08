# RetroArcade Hub 🕹️

Plataforma web de jogos clássicos. Começa com **Snake** já jogável; **Tetris**,
**Sudoku** e **Xadrez** seguem o roadmap por fases.

## Stack

| Camada    | Tecnologia                                       |
| --------- | ------------------------------------------------ |
| Build     | Vite 7                                           |
| UI        | React 19 + TypeScript 5 (strict)                 |
| Routing   | React Router 7 (code-splitting por rota)         |
| State     | Zustand 5 (tema, settings, high scores)          |
| Persist.  | localforage (IndexedDB, fallback localStorage)   |
| Testes    | Vitest + Testing Library + jsdom                 |
| Qualidade | ESLint 9 + Prettier + Husky (lint-staged)        |
| CI        | GitHub Actions (lint → typecheck → test → build) |

## Rodando localmente

```bash
npm install
npm run dev        # dev server (http://localhost:5173)
npm run build      # typecheck + build de produção (dist/)
npm test           # testes unitários (Vitest)
npm run lint       # ESLint
```

## Estrutura

```
src/
├── core/           # Engine compartilhado (framework-agnostic)
│   ├── hooks/      # useGameLoop (delta time, fps limit, pause), useTheme
│   ├── input/      # InputManager (teclado, swipe, D-pad unificados)
│   ├── state/      # gameStore (Zustand) + gameRegistry (catálogo de jogos)
│   ├── storage/    # StorageService (localforage, tipado, por-jogo)
│   └── utils/      # grid math, colisão, RNG
├── ui/             # UI Kit (design system em CSS variables)
│   ├── layout/     # Navbar, Footer, GameShell, GameCard
│   ├── elements/   # Button, Card, Modal, ScoreBoard, VirtualPad
│   └── theme/      # tokens, reset, animações
├── games/
│   └── snake/      # snakeLogic.ts (puro, testável) + SnakeGame.tsx (canvas)
└── routes/         # home, game/:slug (lazy), scores, settings, 404
```

## Design

- **Lógica ≠ render**: cada jogo tem `*Logic.ts` com funções puras
  (sem DOM/React) → 100% testável e portável.
- **Game loop genérico**: `useGameLoop({ tick, paused, fpsLimit })` com
  delta time corrigido — velocidade independente de FPS.
- **Input unificado**: `InputManager` normaliza setas/WASD, swipe e o
  D-pad virtual; bloqueia virada de 180° em jogos real-time.
- **Persistência por jogo**: recorde e leaderboard separados por slug,
  com export/import JSON.

## Roadmap

- [x] Fase 0 — Fundação (Vite + core + UI Kit + CI)
- [x] Fase 1 — Snake em canvas sobre o core
- [x] Fase 2 — Tetris (SRS + 7-bag + ghost/hold, canvas)
- [x] Fase 3 — Sudoku (geração com solução única, DOM)
- [x] Fase 4 — Xadrez (IA minimax α-β + quiescência, DOM)
- [ ] Fase 5 — Polish, PWA, E2E
