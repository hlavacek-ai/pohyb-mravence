# Architektura aplikace "Pohyb mravence"

Tento projekt je postaven na Vite + React + Vanilla CSS a slouží k výuce kinematiky (pozorování dráhy mravence v závislosti na čase).

## Struktura projektu

- `src/` - Zdrojové kódy React aplikace
  - `main.jsx` - Vstupní bod, React DOM.
  - `App.jsx` - Hlavní komponenta. Spravuje stav (běh simulace, nasbíraná data, přepínání záložek).
  - `components/` - Rozdělení do logických částí:
    - `SimulationTab.jsx` - Kreslící plátno `<canvas>`, renderování milimetrového papíru a polohy mravence. 
      - Obsahuje také interaktivní odměřování.
    - `GraphTab.jsx` - Druhá záložka odemčená po odměření, používá `react-chartjs-2` k vykreslení dat.
    - `DataTable.jsx` - Tabulka pro záznam nasbíraných dat (`Čas [s]`, `Dráha [mm]` a automaticky počítaný `Přírůstek dráhy [mm]`).
    - `Sidebar.jsx` - Postranní panel s nastavením a informacemi o stavu.
- `src/styles/` - CSS soubory pro aplikaci.
- `public/` - Statické assety (obrázky).

## Stavová logika (React State)
- `antPath`: Pole objektů `{x, y, time, angle}` zachycující reálný pohyb mravence včetně směrového úhlu pohybu.
- `measuredData`: Pole naměřených dat `[{time: 0, distance: 0}, {time: 5, distance: X}, ...]` doplňované uživatelem.
- `isSimulating`: Boolean určující, zda zrovna probíhá prvotní "skutečný" pohyb mravence.
- `isReplaying`: Boolean pro fázi odměřování po 5 s krocích.
- `activeTab`: `'simulation' | 'graph'` - Odemčení záložky pro graf závisí na vyplnění `measuredData`.

## Fyzikální a vykreslovací model mravence
- Rychlost je zvolena tak, aby plátno prošel za 45 až 60 s.
- Směr se mění náhodně v úhlu 2 až 4 hodiny (od cca -30° do +30° vzhledem ke vodorovné ose) každou sekundu.
- Rychlost se mění o +/- 20 % každé 2 s.
- **Orientace ikony ve směru pohybu:**
  - Hlava mravence (v grafice i ve vektorovém fallbacku) v neotočeném stavu směřuje nahoru (ve směru $-y$).
  - Při vykreslování se aplikuje transformace `ctx.rotate(angle + Math.PI / 2)`.
  - Během plynulé simulace se mravenec natáčí podle tečny své trajektorie.
  - Ve fázi odměřování (po 5s krocích) jsou šedý i modrý mravenec natočeni ve směru posunutí daného kroku ($\operatorname{atan2}(y_2 - y_1, x_2 - x_1)$).

## Responzivita a podpora tabletů (*portrait* i *landscape*)
- **Rozložení:** Použití `100dvh` a flexibilní kontejnery (`min-height: 0`) brání překrývání plátna tabulkou a umožňují plynulé scrollování stránky v *portrait* režimu i na nižších *landscape* obrazovkách tabletů.
- **Scrollovatelné plátno (`SimulationTab.jsx`):** Plátno je v kontejneru `.simulation-canvas-scroll` (`overflow: auto`), zachovává si minimální rozměry `720 × 420 px` (případně rozměr vygenerované dráhy při otočení tabletu) a změny velikosti sleduje přes `ResizeObserver`.
- **Dotykové měření:** Ovládací lišta měření (`.measure-toolbar`) je umístěna nad plátnem, aby nezakrývala mravence. Umožňuje přepínat mezi režimem `Pravítko` (`touch-action: none` pro tažení úsečky) a `Posun plátna` (`touch-action: pan-x pan-y` pro scrollování prstem). Popisek délky v mm se vykresluje nad prstem a drží se v mezích plátna.
