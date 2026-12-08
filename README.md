# Orbit Launcher

A GNOME Shell extension that shows quick actions as 3D rings.
*Português abaixo.*

Press **Super+Z**. The top ring holds the categories; choose one and a second
ring with its actions opens below it.

| Category | Actions |
|---|---|
| Sound | output device, volume up/down, mute microphone |
| Screen | night light, dark style, screenshot, turn off the screen |
| System | Bluetooth, do not disturb, show IP address |
| Commands | up to four commands of your own |
| Power | lock, suspend, shut down in 15 min / 30 min / 1 h / 2 h |

**Controls:** ← → or the mouse wheel rotate · drag the ring sideways ·
Enter or click chooses · ↑ or Esc goes back · Esc on the top ring closes.

Below the rings it shows CPU, memory, CPU temperature and battery.

The shortcut, the categories and the commands are set in the preferences.

Supports GNOME Shell 51. Licensed under GPL-2.0-or-later.

### Install from source

```sh
gnome-extensions pack --podir=po --extra-source=lib --extra-source=sounds --force
gnome-extensions install --force orbitlauncher@pedrovaptbr.github.io.shell-extension.zip
```

Then log out and back in, and enable it in the Extensions app.

### Project structure

```
extension.js        enable/disable and the keyboard shortcut
prefs.js            preferences window
lib/actions.js      what each item does (sound, screen, system, power, commands)
lib/categories.js   the categories and items shown in the rings
lib/order.js        the order of the categories and items in the rings
lib/launcher.js     the open launcher: layer, keyboard, mouse, the two rings
lib/ring.js         one 3D ring (position, scale, depth order)
lib/look.js         colors, font and outlined text
lib/systemInfo.js   CPU, memory, temperature and battery
lib/utils.js        small shared helpers
schemas/            settings
sounds/click.wav    built-in click
po/                 translations
```

---

## Português

Uma extensão do GNOME Shell que mostra atalhos rápidos em anéis 3D.

Aperte **Super+Z**. O anel de cima tem as categorias; escolha uma e abre
embaixo um segundo anel com as ações dela.

| Categoria | Ações |
|---|---|
| Som | saída de som, volume +/−, mutar microfone |
| Tela | luz noturna, tema escuro, captura de tela, desligar a tela |
| Sistema | Bluetooth, não perturbe, mostrar IP |
| Comandos | até quatro comandos seus |
| Energia | bloquear, suspender, desligar em 15 min / 30 min / 1 h / 2 h |

**Controles:** ← → ou a rodinha do mouse giram · arraste o anel para os lados ·
Enter ou clique escolhe · ↑ ou Esc volta · Esc no anel de cima fecha.

Embaixo dos anéis aparecem CPU, memória, temperatura da CPU e bateria.

O atalho, as categorias e os comandos ficam nas configurações da extensão.

Funciona no GNOME Shell 51. Licença GPL-2.0-or-later.
