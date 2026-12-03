# ⚡ AURA BATTLE — Persona 5 3D Modular Edition (Single Player & 1v1 Versus)

**Aura Battle** è un videogioco web interattivo *motion-controlled* ispirato all'estetica ad alto contrasto di **Persona 5**. Gli smartphone dei giocatori fungono da controller inerziali wireless (tramite l'accelerometro integrato), mentre il PC cattura il flusso della webcam in tempo reale e sovrappone effetti visivi tridimensionali in WebGL (**Three.js**) e grafica HUD stilizzata (**p5.js**).

Progettato con un'architettura modulare ad oggetti (classi ES6), **server HTTPS locale nativo** (con certificato SSL/TLS completo di *Subject Alternative Names*) e **salvataggio persistente dei punteggi**, il progetto funziona in totale autonomia su rete locale o hotspot senza dipendere da tunnel esterni o connessione Internet.

---

## 🎯 Funzionalità Principali

* **Modalità Single Player (30s):** Inserimento del **Nickname**, punteggi differenziati in base alla difficoltà fisica della mossa, sistema **Combo Esponenziale** (`x1` $\rightarrow$ `x2` $\rightarrow$ `x3` $\rightarrow$ `x5` $\rightarrow$ `x8` $\rightarrow$ `x10 MAX`) con finestra temporale di **2,5 secondi**, salvataggio automatico su `data/leaderboard.json`, **Podio Top 3** e **Classifica Globale** scorrevole.
* **Modalità Sfida 1 vs 1 (30s — Player 1 vs Player 2):** Rileva automaticamente 2 smartphone collegati (1° connesso = **Player 1** a sinistra, 2° connesso = **Player 2** a destra). I giocatori condividono una singola webcam in *split-screen* con effetti 3D simultanei su entrambi i lati: il primo che completa la mossa incassa i punti, scala la propria combo (se entro 2,5s) e **spezza l'eventuale combo dell'avversario**. A fine partita viene mostrata una schermata dedicata in stile *All-Out Attack* senza alterare la classifica Single Player.
* **Server HTTPS Locale Nativo & Active Pairing:** Genera automaticamente all'avvio un certificato SSL/TLS con estensioni SAN (`localhost`, `127.0.0.1`, IP locale), sbloccando `DeviceMotionEvent` su Safari (iOS) e Chrome (Android). Include il pulsante **`🔍 CERCA SMARTPHONE`** per scansionare i dispositivi collegati e forzare l'abbinamento bidirezionale.
* **Diagnostica Sensori Mobile & Telemetria Live:** Schermata controller con controllo preventivo `isSecureContext`, gestione permessi iOS 13+, watchdog di 1,5 secondi in caso di sensori bloccati e visualizzazione live degli assi $(X, Y, Z)$ e del gesto rilevato.
* **Selezione Dinamica Musica di Background (BGM):** Pulsante **`🎵 MUSICA BGM`** che interroga l'API `/api/bgm` per rilevare automaticamente tutti i file `.mp3` presenti nella cartella `public/audio/bgm/`.
* **Motore Grafico Ibrido 2D/3D (p5.js + Three.js) & Multi-Webcam:** Canvas WebGL `860x640 px` sovrapposto alla webcam `640x480 px` affinché gli effetti 3D fuoriescano dai bordi del riquadro video, con supporto allo switch tra più videocamere collegate.

---

## 🏗️ Architettura del Sistema

L'applicazione utilizza un modello **Event-Driven Full-Duplex** basato su **WebSocket (`Socket.io`)** e **API REST (`Express`)**:

```text
+-----------------------------------+          +----------------------------------------+
|    CLIENT MOBILE (1 o 2 Device)   |          |        SERVER NODE.JS (Backend)        |
|   mobile.html + MobileController  |          |               server.js                |
+-----------------------------------+          +----------------------------------------+
| - DeviceMotionEvent (IMU ~60Hz)   |          | - HTTPS Server (SSL/TLS con SAN)       |
| - Filtro EMA (alpha = 0.20)       |          | - Assegnazione Slot (1°=P1, 2°=P2)     |
| - Classificatore + Target Assist  |          | - REST API:                            |
|   (+35% boost su target corrente) |          |   * GET  /api/bgm (scansione .mp3)     |
| - Telemetria live & Watchdog 1.5s |          |   * GET/POST /api/scores (JSON DB)     |
+-----------------------------------+          +----------------------------------------+
        |                   ^                                  |                ^
        | emit:             | emit:                            | emit:          | emit:
        | 'phone_motion'    | 'player_assigned'                | 'controller_   | 'pc_scan_mobiles'
        | (throttled 25Hz)  | 'current_target_pose'            |  update'       | 'update_target_pose'
        v                   |                                  v                |
        +-------------------+----------------------------------+----------------+
                                                               |
                                      +------------------------v------------------------+
                                      |             CLIENT PC (Display & Engine)        |
                                      |                   index.html                    |
                                      +-------------------------------------------------+
                                      | - GameEngine.js: Single Player & 1v1 Versus,    |
                                      |   Combo 2.5s, HUD p5.js, Podio Top 3, Classifica|
                                      | - ThreeEffectsEngine.js: Scena WebGL 3D 860x640 |
                                      |   (Centro in Single, Split -5.6/+5.6 in 1v1)    |
                                      | - WebcamManager.js: Video mirror & Multi-Webcam |
                                      | - AudioManager.js: Gestione SFX & BGM dinamica  |
                                      +-------------------------------------------------+
```

### Ruolo dei Moduli e delle Classi

| File | Classe / Modulo | Responsabilità |
| :--- | :--- | :--- |
| **`server.js`** | `Express` + `https.Server` + `Socket.io` | Genera il certificato SSL locale con SAN, gestisce le stanze `pc` e `mobile`, assegna gli slot cronologici (`playerIndex: 1` o `2`), espone `/api/bgm` e salva i punteggi Single Player in `data/leaderboard.json`. |
| **`public/js/GameEngine.js`** | `class GameEngine` | Gestisce la macchina a stati (`START`, `PLAY`, `GAMEOVER`, `VERSUS_PLAY`, `VERSUS_GAMEOVER`), i punteggi differenziati, il sistema combo a 2,5s, l'HUD singolo/split-screen, il Podio Top 3 e la schermata vittoria 1 vs 1. |
| **`public/js/ThreeEffectsEngine.js`** | `class ThreeEffectsEngine` | Gestisce la scena WebGL `860x640 px` trasparente sovrapposta alla webcam, pre-allocando 3 set di gruppi 3D (`Single` al centro, `P1` a sinistra `x = -5.6`, `P2` a destra `x = +5.6`) e le esplosioni di schegge. |
| **`public/js/AudioManager.js`** | `class AudioManager` | Carica dinamicamente i brani `.mp3` tramite `/api/bgm`, gestisce la colonna sonora in loop e gli effetti sonori (`combo`, `target_change`, `gameover`). |
| **`public/js/WebcamManager.js`** | `class WebcamManager` | Gestisce l'acquisizione video specchiata tramite `p5.Capture`, l'enumerazione WebRTC delle videocamere e lo switch pulito tra dispositivi. |
| **`public/js/MobileController.js`** | `class MobileController` | Gestisce permessi iOS/Android, filtro EMA, classificazione delle 8 mosse con *Target Assist (+35%)*, diagnostica sensori e invio dati throttled a 25 Hz. |

---

## 📁 Struttura delle Cartelle

```text
aura-battle-mobile/
├── setup_project.bat             # Script batch Windows per pulizia e creazione struttura
├── server.js                     # Backend Node.js (HTTPS, Socket.io, API REST)
├── package.json                  # Dipendenze npm del progetto
├── package-lock.json             # Versioni esatte delle librerie installate
├── README.md                     # Documentazione del progetto
├── data/
│   └── leaderboard.json          # Archivio persistente dei risultati Single Player
└── public/
    ├── index.html                # Interfaccia principale PC (Single Player, 1v1, modali)
    ├── mobile.html               # Interfaccia controller per smartphone
    ├── css/
    │   ├── pc.css                # Foglio di stile PC (estetica Persona 5)
    │   └── mobile.css            # Foglio di stile Smartphone
    ├── js/
    │   ├── AudioManager.js       # Classe gestione audio e BGM
    │   ├── WebcamManager.js      # Classe gestione multi-webcam
    │   ├── ThreeEffectsEngine.js # Classe effetti 3D Three.js (Single + Dual 1v1)
    │   ├── GameEngine.js         # Classe logica di gioco e UI
    │   └── MobileController.js   # Classe sensori smartphone
    └── audio/
        ├── combo.mp3             # Effetto sonoro: mossa completata
        ├── target_change.mp3     # Effetto sonoro: cambio mossa obiettivo
        ├── gameover.mp3          # Effetto sonoro: fine partita
        └── bgm/                  # Sottocartella dedicata alle musiche di background (.mp3)
            └── (inserisci qui uno o più file .mp3, es. bgm.mp3, acid_jazz.mp3...)
```

---

## 🛠️ Procedura di Installazione ed Esecuzione

### Fase 1: Prerequisiti
* **Node.js** (v18 LTS o superiore): scaricabile da [nodejs.org](https://nodejs.org/).
* **Browser moderni:** Google Chrome o Microsoft Edge su PC; Google Chrome (Android) o Safari (iOS) su smartphone.
* **Webcam** integrata o USB collegata al PC.

### Fase 2: Passi Preliminari (Setup Cartella e Dipendenze `npm`)
1. Apri il terminale (Prompt dei comandi o PowerShell) e spostati nella cartella del progetto:
   ```bash
   cd percorso/della/cartella/aura-battle-mobile
   ```
2. *(Solo su Windows, se PowerShell blocca l'esecuzione di `npm`)* Abilita gli script locali eseguendo:
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```
3. *(Opzionale, su Windows)* Se stai migrando da una vecchia versione con file sparsi, esegui **`setup_project.bat`** per creare automaticamente l'albero delle directory (`data/`, `public/css/`, `public/js/`, `public/audio/bgm/`).
4. Inizializza il progetto Node.js e installa le dipendenze necessarie (`express`, `socket.io`, `selfsigned`):
   ```bash
   npm init -y
   npm install express socket.io selfsigned
   ```
   *(Se `package.json` è già presente nella cartella, è sufficiente eseguire `npm install`.)*
5. **Configurazione Audio:**
   * Posiziona gli effetti sonori `combo.mp3`, `target_change.mp3` e `gameover.mp3` in `public/audio/`.
   * Posiziona uno o più file musicali `.mp3` in **`public/audio/bgm/`**.

### Fase 3: Configurazione della Rete Locale
Per evitare che il router Wi-Fi scolastico/aziendale blocchi la comunicazione diretta tra dispositivi (*AP / Client Isolation*), **attiva l'Hotspot Wi-Fi su uno degli smartphone e collega sia il PC che l'eventuale secondo smartphone a quell'hotspot**.

### Fase 4: Avvio del Server e Connessione
1. Avvia il server HTTPS locale dal terminale:
   ```bash
   node server.js
   ```
   Il terminale mostrerà gli URL locali (esempio):
   ```text
   ==================================================
   ⚡ AURA BATTLE SERVER HTTPS (SINGLE + 1v1 VERSUS) ⚡
   --------------------------------------------------
   🖥️  PC DISPLAY: https://localhost:3000
   📱 CONTROLLER: [https://192.168.1.45:3000/mobile.html](https://192.168.1.45:3000/mobile.html)
   ==================================================
   ```
2. **Sul PC:**
   * Apri **`https://localhost:3000`** su Chrome o Edge.
   * Clicca su **Avanzate** $\rightarrow$ **Procedi su localhost (non sicuro)** per accettare il certificato SSL locale.
   * Concedi l'accesso alla **Webcam** (se ne hai più di una, selezionala dal menu **`📷 WEBCAM`** in alto a destra).
   * Clicca su **`🎵 MUSICA BGM`** per scegliere il brano di sottofondo.
3. **Sugli Smartphone (1 per Single Player, 2 per Sfida 1 vs 1):**
   * Apri nel browser mobile l'indirizzo **`https://[IP-DEL-PC]:3000/mobile.html`** mostrato nel terminale.
   * Accetta l'avviso di sicurezza HTTPS (*Avanzate $\rightarrow$ Procedi* su Chrome Android; *Mostra dettagli $\rightarrow$ Visita questo sito web* su Safari iOS).
   * Sul PC, premi **`🔍 CERCA SMARTPHONE`** per verificare l'abbinamento e l'assegnazione automatica (**1° connesso = Player 1**, **2° connesso = Player 2**).
   * Su ciascuno smartphone, tocca **`ATTIVA SENSORI MOTION`** (e concedi l'accesso ai sensori se richiesto da iOS).
4. **Avvio della Partita:**
   * **Single Player:** Inserisci il tuo **Nickname** e clicca su **`⚡ INIZIA PARTITA (30s) ⚡`**.
   * **Sfida 1 vs 1:** Posizionatevi affiancati davanti alla webcam (**Player 1 a sinistra**, **Player 2 a destra**) e clicca su **`⚔️ SFIDA 1 CONTRO 1 (P1 vs P2)`**.

---

## 🕹️ Guida alle 8 Mosse, Punteggi & Sistema Combo

### Sistema Punti e Moltiplicatori
* **Assegnazione Punti:** I punti vengono assegnati **esclusivamente al completamento della mossa** (riempimento completo della barra inferiore).
* **Finestra Combo (2,5 secondi):** Se completi la mossa richiesta entro **2,5 secondi** dalla sua comparsa, avanzi nella progressione esponenziale dei moltiplicatori:
  $$\text{x1} \longrightarrow \text{x2} \longrightarrow \text{x3} \longrightarrow \text{x5} \longrightarrow \text{x8} \longrightarrow \text{x10 (MAX)}$$
* **In Sfida 1 vs 1:** Il primo giocatore che completa la mossa guadagna `Punti Base × Moltiplicatore`, scala la propria combo (se entro 2,5s) e **resetta a `x1` l'eventuale combo dell'avversario**.

### Tabella delle Mosse (Mano Destra)

| Mossa | Difficoltà / Punti Base | Esecuzione Fisica (Mano Destra) | Firma Matematica Sensore | Effetto Visivo 3D (`Three.js`) |
| :--- | :--- | :--- | :--- | :--- |
| **Siuuu** | Alta (**150 PT**) | Piccolo salto in aria e atterraggio allargando le braccia verso il basso. | $||a|| > 17.5$ oppure ($\Delta E_{\text{din}} > 7.5$ e $|a_z| > 5.0$) | 16 saette dorate radiali frastagliate + 3 onde d'urto toroidali + Screen Shake. |
| **Calmo nel caos** | Alta (**150 PT**) | Immobilità assoluta al centro del petto per 1.5 secondi. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $||a - 9.81|| < 1.2$, $|a_x| < 1.5$, $|a_y| < 2.2$ | Sfera geodetica wireframe viola al centro + 4 anelli toroidali in espansione. |
| **Six-Seven (67)** | Media-Alta (**130 PT**) | Cellulare piatto in orizzontale (palmo in su), mani alternate su e giù a bilancia. | $(|a_z| \ge 4.8 \text{ o } |a_x| \ge 4.5)$, $\text{Var} \ge 1.8$, $||a|| < 17.0$ | 14 sprite 3D **"67"** in volo prospettico verso la camera + 5 fendenti cremisi. |
| **Floor Move / Emote** | Media-Alta (**130 PT**) | Rotazione o inclinazione rapida sul piano del cellulare a ritmo di balletto. | $|a_z| > 4.0$, $|a_x| > 2.8$ (escluso Six-Seven) | Griglia prospettica 3D rosa neon rotante + 2 poliedri wireframe ciano e magenta. |
| **Aura Walk** | Media (**115 PT**) | Camminata lenta e cadenzata da passerella tenendo il telefono in mano. | $10.2 \le ||a|| \le 14.5$, $1.2 \le \text{Var} \le 3.8$, $|a_z| < 4.5$ | 32 fasci di luce dorati ascendenti + doppio anello passerella inclinato. |
| **Mewing** | Base (**100 PT**) | Smartphone tenuto in verticale e immobile vicino alla linea della mascella. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $a_y > 6.2$, $|a_x| < 2.2$ | 18 cristalli glaciali ciano wireframe orbitanti + lama manga affilata. |
| **Double Biceps** | Base (**100 PT**) | Braccio piegato a $90^\circ$ da culturista con smartphone ruotato di lato e fermo. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $|a_x| > 5.2$, $|a_y| < 4.5$ | Cornice perimetrale 3D rosso fuoco esterna alla webcam + 40 braci incandescenti. |
| **Il Mezzo Sorriso** | Base (**100 PT**) | Mano leggermente inclinata di sbieco ($30^\circ-45^\circ$) in posa statica. | $\Delta E_{\text{din}} < 1.8$, $\text{Var} < 2.0$, $2.2 \le |a_x| \le 5.0$, $a_y \ge 4.2$ | 6 coni di luce volumetrica dorata dagli angoli + 12 stelline manga scintillanti. |

---

## 🔧 Risoluzione Problemi & Manutenzione

* **Il pulsante "ATTIVA SENSORI MOTION" non invia dati:**
  * Verifica che l'indirizzo aperto sul telefono inizi con **`https://`** e non `http://` (i browser bloccano l'accelerometro su connessioni non sicure).
  * **Android (Chrome):** Tocca l'icona delle impostazioni accanto alla barra dell'URL $\rightarrow$ *Autorizzazioni* $\rightarrow$ attiva **Sensori di movimento**.
  * **iPhone (Safari):** Se hai negato per errore il popup dei permessi, chiudi completamente Safari dallo switcher app, riapri la pagina e tocca **Consenti**.
* **Firewall di Windows:** Al primo avvio di `node server.js`, spunta sia **Reti private** che **Reti pubbliche** nella finestra di Windows Defender Firewall e clicca su **Consenti accesso**.
* **Reset Classifica Single Player:** Sostituisci il contenuto di `data/leaderboard.json` con `[]`.
* **Trasferimento su un altro PC:** Copia tutti i file e le cartelle **escludendo `node_modules/`**, quindi lancia `npm install` sul nuovo computer.