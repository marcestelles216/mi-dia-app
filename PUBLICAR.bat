@echo off
cd /d "%~dp0"
echo Preparando iconos...
node herramientas\preparar-iconos.mjs

rem Si Firebase no esta instalado, se usa con npx (lo descarga la primera vez)
set FB=firebase
where firebase >nul 2>nul || set FB=npx -y firebase-tools

echo Comprobando la sesion de Firebase...
call %FB% projects:list >nul 2>nul
if errorlevel 1 (
  echo Hay que iniciar sesion en Firebase con tu cuenta de Google. Se abrira el navegador.
  call %FB% login
)

echo Publicando en Firebase (proyecto de .firebaserc)...
call %FB% deploy
if errorlevel 1 (
  echo.
  echo *** NO se ha publicado. Mira el error de arriba. ***
) else (
  echo.
  echo Listo: mira la direccion de Hosting que aparece arriba
)
pause
