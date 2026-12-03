@echo off
chcp 65001 >nul
echo ========================================================
echo   AURA BATTLE - PULIZIA E CREAZIONE STRUTTURA MODULARE
echo ========================================================
echo.

:: Verifica di trovarsi nella cartella corretta
if not exist "package.json" (
    echo [ERRORE] Esegui questo script dentro la cartella 'aura-battle-mobile'!
    pause
    exit /b 1
)

echo [1/5] Salvataggio temporaneo file audio esistenti...
if not exist "_temp_audio" mkdir "_temp_audio"
if exist "public\audio\*.mp3" copy /Y "public\audio\*.mp3" "_temp_audio\" >nul
if exist "public\audio\bgm\*.mp3" copy /Y "public\audio\bgm\*.mp3" "_temp_audio\" >nul

echo [2/5] Rimozione vecchi file sorgente sparsi...
if exist "public\sketch.js" del /Q "public\sketch.js"
if exist "public\threeEffects.js" del /Q "public\threeEffects.js"
if exist "public\mobile.js" del /Q "public\mobile.js"
if exist "public\index.html" del /Q "public\index.html"
if exist "public\mobile.html" del /Q "public\mobile.html"
if exist "public\css" rmdir /S /Q "public\css"
if exist "public\js" rmdir /S /Q "public\js"

echo [3/5] Creazione nuove cartelle di progetto...
if not exist "data" mkdir "data"
if not exist "public" mkdir "public"
if not exist "public\css" mkdir "public\css"
if not exist "public\js" mkdir "public\js"
if not exist "public\audio" mkdir "public\audio"
if not exist "public\audio\bgm" mkdir "public\audio\bgm"

echo [4/5] Ripristino file audio nelle rispettive cartelle...
if exist "_temp_audio\combo.mp3" move /Y "_temp_audio\combo.mp3" "public\audio\" >nul
if exist "_temp_audio\target_change.mp3" move /Y "_temp_audio\target_change.mp3" "public\audio\" >nul
if exist "_temp_audio\gameover.mp3" move /Y "_temp_audio\gameover.mp3" "public\audio\" >nul
:: Tutti gli altri mp3 (es. bgm.mp3) vengono spostati in public\audio\bgm\
if exist "_temp_audio\*.mp3" move /Y "_temp_audio\*.mp3" "public\audio\bgm\" >nul
rmdir /S /Q "_temp_audio"

echo [5/5] Creazione file vuoti della nuova struttura...
if not exist "data\leaderboard.json" echo []> "data\leaderboard.json"
type nul > "server.js"
type nul > "public\index.html"
type nul > "public\mobile.html"
type nul > "public\css\pc.css"
type nul > "public\css\mobile.css"
type nul > "public\js\AudioManager.js"
type nul > "public\js\WebcamManager.js"
type nul > "public\js\ThreeEffectsEngine.js"
type nul > "public\js\GameEngine.js"
type nul > "public\js\MobileController.js"

echo.
echo ========================================================
echo   OPERAZIONE COMPLETATA CON SUCCESSO!
echo   Ora incolla i codici nei rispettivi file appena creati.
echo ========================================================
pause