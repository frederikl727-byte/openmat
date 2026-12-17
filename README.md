# OpenMat

Matematik i Word og som selvstændig app: beregn, løs ligninger, definer variabler og funktioner, og tegn grafer. Åben kildekode (MIT).

OpenMat findes i tre udgaver, som deler den samme regnekerne (`web/engine.js`):

| Udgave | Hvor |
|---|---|
| **Word-tilføjelse** | Word på Windows og Mac, og Word på nettet (også på Linux) |
| **Desktop-app** | Windows, Linux Mint/Ubuntu og Mac |
| **Webudgave** | Enhver nyere browser |

## Brug i Word

Skriv en ligning med **Alt+=**, sæt markøren i den, og brug fanen **OpenMat**:

| Knap | Handling |
|---|---|
| Beregn | Skriver resultatet efter ligningen |
| Løs ligning | Skriver løsningerne efter ligningen |
| Graf | Indsætter grafen som billede under ligningen |
| Definer | Sætter "Definer:" foran, fx `a=5` eller `f(x)=2x+1`. Gælder for ligningerne nedenfor |
| Panel | Grader/radianer, antal cifre, og et felt til at skrive og indsætte matematik |

## Brug i appen

| Tast | Handling |
|---|---|
| Enter | Ny matematiklinje |
| Alt+B / Alt+L | Beregn / løs ligning |
| Alt+D / Alt+G | Definer / graf |
| Alt+M / Alt+T | Ny matematik- / tekstlinje |
| Ctrl+S / Ctrl+O | Gem / åbn `.omat`-fil |

Vinkler er i grader som standard. `log` er titalslogaritmen, `ln` den naturlige.

## Kode

| Sti | Hvad |
|---|---|
| `web/engine.js` | Regnekerne og graf-tegning |
| `web/app.js`, `index.html`, `style.css` | Dokument-appen |
| `web/word/` | Word-tilføjelsen. `omml.js` oversætter Words ligninger, `manifest.xml` beskriver fanen |
| `web/vendor/` | MathLive og nerdamer (begge MIT) |
| `src-tauri/` | Desktop-appen (Tauri) |
| `.github/workflows/` | Udgiver web-delen og bygger apps |
| `tools/serve.ps1` | Lokal testserver på `http://localhost:8765` |

Selvtest: åbn `http://localhost:8765/index.html#test` og se konsollen (F12).

## Kendte begrænsninger

- Trigonometriske ligninger viser de første få løsninger, ikke den generelle løsning med n.
- Ligninger uden eksakt løsning vises kun som tilnærmelse.
- Ingen statistik, enheder, integraler, matricer eller differentialligninger endnu.
- Word-tilføjelsen kræver internet. Desktop-appen gør ikke.
