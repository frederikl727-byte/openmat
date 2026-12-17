# OpenMat

Matematik i Word og som selvstændig app: beregn, løs ligninger, definer variabler og funktioner, og tegn grafer. Åben kildekode (MIT).

OpenMat findes i tre udgaver, som deler den samme regnekerne (`web/engine.js`):

| Udgave | Hvor |
|---|---|
| **Word-tilføjelse** | Word på Windows og Mac, og Word på nettet (også på Linux) |
| **Desktop-app** | Windows, Linux Mint/Ubuntu og Mac |
| **Webudgave** | Enhver nyere browser |

## Installer appen

Hent filen til dit system på [download-siden](https://github.com/frederikl727-byte/openmat/releases/latest).

- **Windows:** Kør `x64-setup.exe`. Appen er ikke signeret, så Windows kan advare: vælg **Flere oplysninger** → **Kør alligevel**.
- **Linux Mint 21+ / Ubuntu 22.04+:** Dobbeltklik på `.deb`-filen og vælg **Installer pakke**. Alternativt: gør `.AppImage`-filen kørbar og start den.
- **Mac:** Åbn `.dmg`-filen og træk OpenMat til **Programmer**. Appen er ikke signeret hos Apple. Bliver den blokeret, så vælg **Systemindstillinger** → **Anonymitet & sikkerhed** → **Åbn alligevel**.
- **Uden installation:** Brug [webudgaven](https://frederikl727-byte.github.io/openmat/).

## Installer i Word

Hent først [manifest.xml](https://frederikl727-byte.github.io/openmat/word/manifest.xml) (højreklik → Gem link som).

- **Word på nettet (også Linux):** **Tilføjelsesprogrammer** → **Flere tilføjelsesprogrammer** → **Mine tilføjelsesprogrammer** → **Upload mit tilføjelsesprogram**, og vælg filen. Skoler og firmaer kan have slået det fra.
- **Word på Windows:** Installer [Node.js](https://nodejs.org), og kør `npx office-addin-dev-settings sideload manifest.xml desktop --app word` i mappen med filen.
- **Word på Mac:** Læg filen i `~/Library/Containers/com.microsoft.Word/Data/Documents/wef` (opret mappen, hvis den mangler), og genstart Word. OpenMat ligger under **Tilføjelsesprogrammer**.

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
