# DOCUMENTO DI CONTESTO E SPECIFICHE TECNICHE: PROGETTO "AURA BATTLE" (Persona 5 3D Modular Edition)

> **Istruzione per l'AI nella nuova chat:** Questo documento descrive lo stato attuale, l'architettura, le logiche matematiche e la struttura dei file del progetto **Aura Battle** nella sua versione più aggiornata e funzionante. Usa queste specifiche come base di partenza per qualsiasi nuova funzionalità, modifica o debug richiesto dall'utente, mantenendo intatti il funzionamento della connessione locale HTTPS/WebSocket, il motore di riconoscimento inerziale delle mosse e l'estetica ad alto contrasto ispirata a *Persona 5*.

---

## 1. Panoramica e Obiettivo del Progetto
**Aura Battle** è un videogioco web interattivo *motion-controlled* sviluppato come progetto didattico/scolastico (target: Istituto Tecnico Informatico). 
* **Funzionamento:** Lo smartphone del giocatore funge da controller inerziale wireless (sfruttando l'accelerometro integrato), mentre il PC cattura il flusso della webcam in tempo reale e sovrappone effetti visivi tridimensionali in WebGL (**Three.js**) e grafica HUD stilizzata (**p5.js**).
* **Estetica:** Interamente ispirata a **Persona 5** (sfondo nero pece `#050505`, rosso cremisi `#E60012`, giallo elettrico `#FFE600`, ciano `#00E5FF`, riquadri inclinati `skewX`, font *Bebas Neue* e *Permanent Marker*).
* **Indipendenza dalla Rete Esterna:** Gira interamente in locale su un **server HTTPS nativo** (con certificato autofirmato dotato di *Subject Alternative Names*) pensato per essere usato su rete Wi-Fi locale o Hotspot smartphone, eliminando la necessità di tunnel pubblici (`localtunnel`, `cloudflared`, `ngrok`) e librerie CDN per Socket.io.

---

## 2. Stack Tecnologico e Dipendenze
* **Backend:** Node.js, Express (`express`), Socket.io (`socket.io`), Generatore SSL/TLS locale (`selfsigned`).
* **Frontend PC:** HTML5, CSS3 modulare, JavaScript ES6 (organizzato in Classi), **p5.js** (v1.9.0 per webcam, HUD, popups e podio), **Three.js** (r128 per effetti 3D WebGL), WebRTC (`navigator.mediaDevices` per multi-webcam), HTML5 Audio API.
* **Frontend Mobile:** HTML5, CSS3, JavaScript ES6 (Classe `MobileController`), `DeviceMotionEvent` API.
* **Persistenza Dati:** File JSON locale (`data/leaderboard.json`) gestito tramite API REST su Express.

---

## 3. Struttura Attuale delle Cartelle e dei File

```text
aura-battle-mobile/
├── setup_project.bat             # Script batch Windows per pulizia e creazione struttura
├── server.js                     # Backend Node.js (HTTPS con SAN, Socket.io Rooms, API REST)
├── package.json                  # Dipendenze npm (express, socket.io, selfsigned)
├── package-lock.json
├── README.md                     # Documentazione completa del progetto
├── data/
│   └── leaderboard.json          # Archivio persistente JSON con tutti i punteggi delle partite
└── public/
    ├── index.html                # Interfaccia principale PC (canvas, overlay nickname, modali)
    ├── mobile.html               # Interfaccia controller per smartphone
    ├── css/
    │   ├── pc.css                # Foglio di stile PC (estetica Persona 5)
    │   └── mobile.css            # Foglio di stile Smartphone
    ├── js/
    │   ├── AudioManager.js       # Classe gestione SFX + caricamento dinamico BGM da cartella
    │   ├── WebcamManager.js      # Classe cattura video specchiata e switch multi-webcam
    │   ├── ThreeEffectsEngine.js # Classe motore WebGL 3D (Three.js) per le 8 auree e combo
    │   ├── GameEngine.js         # Classe logica di gioco, HUD p5.js, nickname, combo, podio e classifica
    │   └── MobileController.js   # Classe sensori IMU, filtro EMA e Target Assist (+35%)
    └── audio/
        ├── combo.mp3             # Effetto sonoro al completamento di una mossa
        ├── target_change.mp3     # Effetto sonoro al cambio mossa obiettivo
        ├── gameover.mp3          # Effetto sonoro di fine partita
        └── bgm/                  # Sottocartella dedicata alle musiche di background (.mp3)
```

---

## 4. Architettura Client-Server, Rete e API

### A. Rete HTTPS Locale e Active Pairing (`server.js`)
* All'avvio, `server.js` rileva l'IP locale tramite `os.networkInterfaces()` e genera un certificato SSL/TLS con `selfsigned` includendo l'estensione **Subject Alternative Name (SAN)** per `localhost`, `127.0.0.1` e l'IP locale (indispensabile affinché Chrome su PC consenta l'upgrade da `https://` a `wss://`).
* Le librerie client `/socket.io/socket.io.js` sono servite direttamente dal server Node.js per funzionare anche in assenza di traffico dati Internet.
* **Stanze Socket.io:** I client si registrano tramite l'evento `register_role` nelle stanze `'pc'` e `'mobile'`. Il server mantiene una `Map` (`connectedMobiles`) dei dispositivi mobile attivi.
* **Pulsante `🔍 CERCA SMARTPHONE`:** Dal PC l'utente può forzare una scansione (`pc_scan_mobiles`). Il server verifica i socket connessi nella stanza `'mobile'`, invia allo smartphone l'evento `paired_with_pc` e restituisce al PC la lista dispositivi (`mobile_devices_list`) o l'URL esatto da aprire sul telefono (`https://[IP]:3000/mobile.html`).

### B. Endpoints API REST (`server.js`)
* **`GET /api/bgm`**: Scansiona la directory `public/audio/bgm/` e restituisce l'elenco JSON di tutti i file `.mp3` presenti (`{ tracks: [{ filename, url, label }] }`), permettendo all'utente di scegliere la colonna sonora prima della partita tramite il pulsante `🎵 MUSICA BGM`.
* **`GET /api/scores`**: Legge e restituisce l'array ordinato dei punteggi salvati in `data/leaderboard.json`.
* **`POST /api/scores`**: Riceve `{ nickname, score }`, genera un record `{ id, nickname, score, date }`, lo salva in `data/leaderboard.json` mantenendo l'ordinamento decrescente e restituisce `{ entry, rank, totalPlayers, scores }`.

---

## 5. Motore Inerziale e Le 8 Mosse Ufficiali (`MobileController.js`)

Lo smartphone (impugnato nella **mano destra**) campiona `accelerationIncludingGravity` $(a_x, a_y, a_z)$ a ~60 Hz, applica un **filtro di smorzamento esponenziale (EMA)** con $\alpha = 0.20$, calcola la magnitudo $||a|| = \sqrt{a_x^2 + a_y^2 + a_z^2}$, l'energia dinamica $\Delta E_{\text{din}} = |||a|| - 9.81|$ e la varianza picco-picco su una finestra mobile di 8 campioni (`HIST_SIZE = 8`). L'emissione WebSocket (`phone_motion`) è limitata tramite throttling a **25 Hz** (ogni `40 ms`).

### Sistema Target Assist (+35%)
Il PC trasmette allo smartphone la mossa obiettivo corrente (`update_target_pose` $\rightarrow$ `current_target_pose`). Se il classificatore rileva un punteggio $\ge 0.30$ per la mossa target, aggiunge un **bonus di +0.35**, rendendo il riconoscimento reattivo e guidato.

### Tabella delle 8 Mosse, Punteggi e Effetti 3D

| Mossa | Categoria | Esecuzione Fisica (Mano Destra) | Firma Matematica Sensore | Punti Base | Effetto Visivo 3D (`ThreeEffectsEngine.js`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Siuuu** | Dinamica | Piccolo salto in aria e atterraggio allargando le braccia verso il basso. | $||a|| > 17.5$ oppure ($\Delta E_{\text{din}} > 7.5$ e $|a_z| > 5.0$) | **150 PT** | 16 saette dorate radiali frastagliate + 3 onde d'urto toroidali dorate + Screen Shake. |
| **Calmo nel caos** | Statica | Immobilità assoluta al centro del petto per 1.5 secondi. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $||a - 9.81|| < 1.2$, $|a_x| < 1.5$, $|a_y| < 2.2$ | **150 PT** | Sfera geodetica wireframe viola al centro + 4 anelli toroidali concentri in espansione. |
| **Six-Seven (67)** | Dinamica | Cellulare piatto in orizzontale (palmo in su), mani alternate su e giù a bilancia. | $(|a_z| \ge 4.8 \text{ o } |a_x| \ge 4.5)$, $\text{Var} \ge 1.8$, $||a|| < 17.0$ | **130 PT** | 14 sprite 3D **"67"** in volo prospettico verso la camera + 5 fendenti rosso cremisi. |
| **Floor Move / Emote** | Dinamica | Rotazione o inclinazione rapida sul piano del cellulare a ritmo di balletto. | $|a_z| > 4.0$, $|a_x| > 2.8$ (escluso Six-Seven) | **130 PT** | Griglia prospettica 3D rosa neon rotante + 2 poliedri wireframe ciano e magenta. |
| **Aura Walk** | Dinamica | Camminata lenta e cadenzata da passerella tenendo il telefono in mano. | $10.2 \le ||a|| \le 14.5$, $1.2 \le \text{Var} \le 3.8$, $|a_z| < 4.5$ | **115 PT** | 32 fasci di luce dorati ascendenti + doppio anello passerella inclinato. |
| **Mewing** | Statica | Smartphone tenuto in verticale e immobile vicino alla linea della mascella. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $a_y > 6.2$, $|a_x| < 2.2$ | **100 PT** | 18 cristalli glaciali ciano wireframe orbitanti + lama manga affilata. |
| **Double Biceps** | Statica | Braccio piegato a $90^\circ$ da culturista con smartphone ruotato di lato e fermo. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $|a_x| > 5.2$, $|a_y| < 4.5$ | **100 PT** | Cornice perimetrale 3D rosso fuoco esterna alla webcam + 40 braci incandescenti. |
| **Il Mezzo Sorriso** | Statica | Mano leggermente inclinata di sbieco ($30^\circ-45^\circ$) in posa statica. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $2.2 \le |a_x| \le 5.0$, $a_y \ge 4.2$ | **100 PT** | 6 coni di luce volumetrica dorata dagli angoli + 12 stelline manga scintillanti. |

---

## 6. Flusso di Gioco, Punteggi, Combo e Rendering (`GameEngine.js` & `ThreeEffectsEngine.js`)

1. **Schermata Iniziale (`START`):**
   * Finché lo smartphone non è connesso, mostra l'avviso di attesa.
   * Appena accoppiati PC e smartphone, compare il campo di input per il **Nickname** e il pulsante `⚡ INIZIA PARTITA (30s) ⚡`.
   * Nella barra superiore sono disponibili: `❓ ISTRUZIONI`, `🔍 CERCA SMARTPHONE`, `🎵 MUSICA BGM` e il selettore `📷 WEBCAM` (che compare automaticamente se sono collegate $\ge 2$ videocamere).
2. **Fase di Gioco (`PLAY` — 30 secondi):**
   * **Rendering Ibrido:** Il canvas p5.js (`640x480 px`) mostra la webcam specchiata e l'HUD; sopra di esso è centrato il canvas WebGL trasparente di Three.js (`860x640 px`, `pointer-events: none`), permettendo agli effetti 3D pre-allocati di **fuoriuscire dai bordi della webcam**.
   * **Assegnazione Punti:** I punti vengono assegnati **esclusivamente al completamento della mossa** (`holdCounter > 12`), calcolati come `basePoints * currentMultiplier`. Dopo ogni completamento scatta un cooldown tecnico (`COOLDOWN_DURATION = 35` frame, ~1.2s) prima della mossa successiva e un'esplosione 3D di schegge (`triggerComboExplosion`).
   * **Sistema Combo Esponenziale a Step (Finestra 2,5 secondi):**
     * Progressione moltiplicatori: **`[1, 2, 3, 5, 8, 10]`** (massimo **x10**).
     * Il timer di `2500 ms` parte alla comparsa della nuova mossa target (`poseAssignedAt`). Se il giocatore completa la mossa entro 2,5 secondi, scala al moltiplicatore successivo; se supera i 2,5 secondi, la combo si resetta a `x1`.
     * Quando il moltiplicatore è $\ge \text{x2}$, compare un **badge pulsante inclinato** vicino al riquadro Score con barra del tempo residuo di 2,5s e un banner temporaneo di attivazione combo.
3. **Schermata Finale (`GAMEOVER`):**
   * Salva automaticamente il punteggio su `data/leaderboard.json` (`POST /api/scores`).
   * Disegna il **Podio Asimmetrico Top 3** (con nickname e punteggio di ciascun posto, evidenziando con pulsazione il giocatore attuale se presente sul podio), mostra il punteggio ottenuto e la posizione globale (`#X su Y`).
   * Offre i pulsanti `🏆 CLASSIFICA TOTALE` (apre una tabella modale scorrevole centrata automaticamente tramite `scrollIntoView` sulla riga del giocatore attuale) e `🔄 NUOVA PARTITA`.

---

## 7. Stato Attuale e Prossimi Passi
* **Stato:** Tutti i moduli sono stati riorganizzati in classi ES6 pulite e pronte all'uso. Il riconoscimento delle mosse, la rete HTTPS locale con pairing attivo, gli effetti 3D Three.js, la selezione BGM dinamica, i punteggi differenziati con combo esponenziale a 2,5s e il salvataggio su `leaderboard.json` sono completi e integrati.
* **Pronto per:** Eventuali nuove funzionalità (es. modalità multiplayer 2 giocatori con 2 smartphone, power-up, difficoltà selezionabile, effetti sonori aggiuntivi, esportazione classifica CSV, ecc.).